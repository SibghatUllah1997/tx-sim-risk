import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  escapeTapDescription,
  escapeTapYaml,
  formatTapBatch,
  formatTapDiff,
  formatTapReport,
} from '../src/tap';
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

function plan(text: string): string | undefined {
  return text.match(/^1\.\.(\d+)$/m)?.[1];
}

describe('escapeTapDescription', () => {
  it('collapses newlines and replaces # so a directive cannot hide in the name', () => {
    expect(escapeTapDescription('plain')).toBe('plain');
    expect(escapeTapDescription('a\nb # SKIP')).toBe('a b _ SKIP');
    expect(escapeTapDescription('a\r\nb\rc')).toBe('a b c');
  });
});

describe('escapeTapYaml', () => {
  it('escapes quotes, backslashes, and newlines inside a YAML string', () => {
    expect(escapeTapYaml('plain')).toBe('plain');
    expect(escapeTapYaml('a "b" \\ c')).toBe('a \\"b\\" \\\\ c');
    expect(escapeTapYaml('a\nb\r\nc')).toBe('a b c');
  });
});

describe('formatTapReport', () => {
  it('emits a failed TAP 13 point for an unlimited approval', () => {
    const text = formatTapReport(generateJsonReportFromAny(HIGH));
    expect(text.startsWith('TAP version 13\n')).toBe(true);
    expect(text.endsWith('\n')).toBe(true);
    expect(plan(text)).toBe('1');
    expect(text).toContain(`not ok 1 - ${UNLIMITED_APPROVAL_RISK}`);
    expect(text).toContain('severity: high');
    expect(text).toContain(
      `message: "${escapeTapYaml(RISK_REASONS[UNLIMITED_APPROVAL_RISK])}"`
    );
    expect(text).not.toContain('no_risks');
    expect(text).not.toContain('unsupported_payload');
  });

  it('emits one passing no_risks point for a clean report', () => {
    const text = formatTapReport(generateJsonReportFromAny(CLEAN));
    expect(plan(text)).toBe('1');
    expect(text).toContain('ok 1 - no_risks');
    expect(text).not.toContain('not ok');
    expect(text).not.toContain('# SKIP');
    expect(text).not.toContain('  ---');
  });

  it('skips an unknown payload instead of calling it a pass', () => {
    const text = formatTapReport(null);
    expect(plan(text)).toBe('1');
    expect(text).toContain('ok 1 - unsupported_payload # SKIP');
    expect(text).toContain('severity: info');
    expect(text).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(formatTapReport(undefined)).toContain('# SKIP');
  });

  it('escapes a reason that contains quotes, hashes, and newlines', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom#todo',
          severity: 'warn' as const,
          reason: 'a "b"\n# SKIP',
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const text = formatTapReport(tampered);
    expect(text).toContain('not ok 1 - custom_todo');
    expect(text).not.toContain('custom#todo');
    expect(text).toContain('severity: warn');
    expect(text).toContain('message: "a \\"b\\" # SKIP"');
    expect(text.split('\n').filter((line) => line.startsWith('not ok')).length).toBe(
      1
    );
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const text = formatTapReport(stripped);
    expect(text).toContain(`not ok 1 - ${BURN_TO_ZERO_ADDRESS_RISK}`);
    expect(text).toContain('severity: warn');
    expect(text).toContain(
      `message: "${escapeTapYaml(RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK])}"`
    );
  });
});

describe('formatTapBatch', () => {
  it('prefixes each point with payload N and skips unknown items', () => {
    const text = formatTapBatch([
      generateJsonReportFromAny(HIGH),
      null,
      generateJsonReportFromAny(CLEAN),
      generateJsonReportFromAny(WARN),
    ]);
    expect(plan(text)).toBe('4');
    expect(text).toContain(`not ok 1 - payload 1: ${UNLIMITED_APPROVAL_RISK}`);
    expect(text).toContain('ok 2 - payload 2: unsupported_payload # SKIP');
    expect(text).toContain('ok 3 - payload 3: no_risks');
    expect(text).toContain(`not ok 4 - payload 4: ${BURN_TO_ZERO_ADDRESS_RISK}`);
  });

  it('emits a zero-test plan for an empty batch', () => {
    const text = formatTapBatch([]);
    expect(text).toBe('TAP version 13\n1..0\n');
  });
});

describe('formatTapDiff', () => {
  it('fails only on risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const text = formatTapDiff(diffReports(baseline, candidate));
    expect(plan(text)).toBe('1');
    expect(text).toContain(`not ok 1 - ${UNLIMITED_APPROVAL_RISK}`);
    expect(text).toContain('severity: high');
  });

  it('passes no_new_risks when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const text = formatTapDiff(diffReports(report, report));
    expect(plan(text)).toBe('1');
    expect(text).toContain('ok 1 - no_new_risks');
    expect(text).not.toContain('not ok');
  });
});
