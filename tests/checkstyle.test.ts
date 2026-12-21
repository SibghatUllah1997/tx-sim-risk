import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  checkstyleSeverityFor,
  formatCheckstyleBatch,
  formatCheckstyleDiff,
  formatCheckstyleReport,
} from '../src/checkstyle';
import { escapeXml } from '../src/junit';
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

describe('checkstyleSeverityFor', () => {
  it('maps high to error, warn to warning, and info to info', () => {
    expect(checkstyleSeverityFor('high')).toBe('error');
    expect(checkstyleSeverityFor('warn')).toBe('warning');
    expect(checkstyleSeverityFor('info')).toBe('info');
  });
});

describe('formatCheckstyleReport', () => {
  it('emits one error per risk on an unlimited approval', () => {
    const xml = formatCheckstyleReport(generateJsonReportFromAny(HIGH));
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(
      true
    );
    expect(xml.endsWith('\n')).toBe(true);
    expect(xml).toContain('<checkstyle version="4.3">');
    expect(xml).toContain('<file name="erc20_approve">');
    expect(xml).toContain('severity="error"');
    expect(xml).toContain(`source="tx-sim-risk.${UNLIMITED_APPROVAL_RISK}"`);
    expect(xml).toContain(
      escapeXml(`${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`)
    );
    expect(xml).not.toContain('unsupported_payload');
  });

  it('emits an empty file for a clean report', () => {
    const xml = formatCheckstyleReport(generateJsonReportFromAny(CLEAN));
    expect(xml).toContain('<file name="erc20_approve"/>');
    expect(xml).not.toContain('<error');
  });

  it('emits an info-level unsupported_payload for an unknown payload', () => {
    const xml = formatCheckstyleReport(null);
    expect(xml).toContain('<file name="unknown">');
    expect(xml).toContain('severity="info"');
    expect(xml).toContain('source="tx-sim-risk.unsupported_payload"');
    expect(xml).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(formatCheckstyleReport(undefined)).toContain('unsupported_payload');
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
    const xml = formatCheckstyleReport(tampered);
    expect(xml).toContain('severity="warning"');
    expect(xml).toContain('a &lt;b&gt; &amp; &quot;c&quot;');
    expect(xml).not.toContain('<b>');
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const xml = formatCheckstyleReport(stripped);
    expect(xml).toContain(`source="tx-sim-risk.${BURN_TO_ZERO_ADDRESS_RISK}"`);
    expect(xml).toContain('severity="warning"');
    expect(xml).toContain(RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]);
  });
});

describe('formatCheckstyleBatch', () => {
  it('emits one file per payload', () => {
    const xml = formatCheckstyleBatch([
      generateJsonReportFromAny(HIGH),
      null,
      generateJsonReportFromAny(CLEAN),
    ]);
    expect(xml).toContain('<file name="payload 1">');
    expect(xml).toContain('<file name="payload 2">');
    expect(xml).toContain('<file name="payload 3"/>');
    expect(xml).toContain(`source="tx-sim-risk.${UNLIMITED_APPROVAL_RISK}"`);
    expect(xml).toContain('source="tx-sim-risk.unsupported_payload"');
    expect(xml).not.toMatch(/<file name="payload 3">/);
  });
});

describe('formatCheckstyleDiff', () => {
  it('fails only on risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const xml = formatCheckstyleDiff(diffReports(baseline, candidate));
    expect(xml).toContain('<file name="diff">');
    expect(xml).toContain(`source="tx-sim-risk.${UNLIMITED_APPROVAL_RISK}"`);
    expect(xml).toContain('severity="error"');
  });

  it('emits an empty file when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const xml = formatCheckstyleDiff(diffReports(report, report));
    expect(xml).toContain('<file name="diff"/>');
    expect(xml).not.toContain('<error');
  });
});
