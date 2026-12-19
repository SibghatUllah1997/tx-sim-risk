import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  escapeXml,
  formatJunitBatch,
  formatJunitDiff,
  formatJunitReport,
} from '../src/junit';
import {
  BURN_TO_ZERO_ADDRESS_RISK,
  RISK_REASONS,
  UNLIMITED_APPROVAL_RISK,
  generateJsonReportFromAny,
  type JsonReport,
} from '../src';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './e2e/fixtures';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');

function counts(xml: string): {
  tests: string | undefined;
  failures: string | undefined;
  skipped: string | undefined;
} {
  const match = xml.match(
    /<testsuites name="[^"]*" tests="(\d+)" failures="(\d+)" skipped="(\d+)" errors="0">/
  );
  return { tests: match?.[1], failures: match?.[2], skipped: match?.[3] };
}

describe('escapeXml', () => {
  it('escapes ampersand, angle brackets, and quotes', () => {
    expect(escapeXml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&apos;&amp;&apos;&lt;/a&gt;'
    );
    expect(escapeXml('plain text')).toBe('plain text');
  });
});

describe('formatJunitReport', () => {
  it('emits one failed testcase per risk on an unlimited approval', () => {
    const xml = formatJunitReport(generateJsonReportFromAny(HIGH));
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true);
    expect(xml.endsWith('\n')).toBe(true);
    expect(counts(xml)).toEqual({ tests: '1', failures: '1', skipped: '0' });
    expect(xml).toContain(`name="${UNLIMITED_APPROVAL_RISK}"`);
    expect(xml).toContain('classname="tx-sim-risk.erc20_approve"');
    expect(xml).toContain('type="high"');
    expect(xml).toContain(escapeXml(RISK_REASONS[UNLIMITED_APPROVAL_RISK]));
    expect(xml).toContain('<testsuite name="erc20_approve"');
    expect(xml).not.toContain('no_risks');
  });

  it('emits one passing no_risks case for a clean report', () => {
    const xml = formatJunitReport(generateJsonReportFromAny(CLEAN));
    expect(counts(xml)).toEqual({ tests: '1', failures: '0', skipped: '0' });
    expect(xml).toContain('name="no_risks"');
    expect(xml).not.toContain('<failure');
    expect(xml).not.toContain('<skipped');
  });

  it('skips an unknown payload instead of calling it a pass', () => {
    const xml = formatJunitReport(null);
    expect(counts(xml)).toEqual({ tests: '1', failures: '0', skipped: '1' });
    expect(xml).toContain('name="unknown"');
    expect(xml).toContain('name="unsupported_payload"');
    expect(xml).toContain(
      'message="Unsupported or unknown transaction data for current decoders."'
    );
    expect(formatJunitReport(undefined)).toContain('<skipped');
  });

  it('escapes a reason that contains XML metacharacters', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom',
          severity: 'warn' as const,
          reason: `a <b> & "c"`,
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const xml = formatJunitReport(tampered);
    expect(xml).toContain('a &lt;b&gt; &amp; &quot;c&quot;');
    expect(xml).not.toContain('<b>');
    expect(xml).toContain('type="warn"');
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const xml = formatJunitReport(stripped);
    expect(xml).toContain(`name="${BURN_TO_ZERO_ADDRESS_RISK}"`);
    expect(xml).toContain(RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]);
  });
});

describe('formatJunitBatch', () => {
  it('emits one testsuite per payload and sums the counts', () => {
    const xml = formatJunitBatch([
      generateJsonReportFromAny(HIGH),
      null,
      generateJsonReportFromAny(CLEAN),
    ]);
    expect(xml).toContain('name="tx-sim-risk batch"');
    expect(counts(xml)).toEqual({ tests: '3', failures: '1', skipped: '1' });
    expect(xml).toContain('<testsuite name="payload 1"');
    expect(xml).toContain('<testsuite name="payload 2"');
    expect(xml).toContain('<testsuite name="payload 3"');
    expect(xml).toContain('classname="tx-sim-risk.payload-1"');
    expect(xml).toContain('classname="tx-sim-risk.payload-2"');
    expect(xml).toContain('name="unsupported_payload"');
    expect(xml).toContain('name="no_risks"');
  });
});

describe('formatJunitDiff', () => {
  it('fails only on risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const xml = formatJunitDiff(diffReports(baseline, candidate));
    expect(xml).toContain('name="tx-sim-risk diff"');
    expect(counts(xml)).toEqual({ tests: '1', failures: '1', skipped: '0' });
    expect(xml).toContain(`name="${UNLIMITED_APPROVAL_RISK}"`);
    expect(xml).toContain('classname="tx-sim-risk.diff"');
  });

  it('passes no_new_risks when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const xml = formatJunitDiff(diffReports(report, report));
    expect(counts(xml)).toEqual({ tests: '1', failures: '0', skipped: '0' });
    expect(xml).toContain('name="no_new_risks"');
    expect(xml).not.toContain('<failure');
  });
});
