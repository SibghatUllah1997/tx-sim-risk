import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  SAST_REPORT_VERSION,
  SAST_SCANNER_ID,
  SAST_SCAN_TIME,
  formatSastBatch,
  formatSastDiff,
  formatSastReport,
  sastSeverityFor,
  sastVulnerabilityId,
  type SastReport,
} from '../src/sast';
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

function parseReport(text: string): SastReport {
  expect(text.endsWith('\n')).toBe(true);
  const parsed: unknown = JSON.parse(text);
  expect(parsed).toEqual(
    expect.objectContaining({
      version: SAST_REPORT_VERSION,
      vulnerabilities: expect.any(Array),
    })
  );
  return parsed as SastReport;
}

describe('sastSeverityFor', () => {
  it('maps high to Critical, warn to Medium, and info to Info', () => {
    expect(sastSeverityFor('high')).toBe('Critical');
    expect(sastSeverityFor('warn')).toBe('Medium');
    expect(sastSeverityFor('info')).toBe('Info');
  });
});

describe('sastVulnerabilityId', () => {
  it('is a stable SHA-256 of name, file, and description', () => {
    const a = sastVulnerabilityId('unlimited_approval', 'erc20_approve', 'msg');
    const b = sastVulnerabilityId('unlimited_approval', 'erc20_approve', 'msg');
    const c = sastVulnerabilityId('unlimited_approval', 'payload 1', 'msg');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(c).not.toBe(a);
  });
});

describe('formatSastReport', () => {
  it('emits one Critical vulnerability for an unlimited approval', () => {
    const report = parseReport(
      formatSastReport(generateJsonReportFromAny(HIGH))
    );
    expect(report.scan.type).toBe('sast');
    expect(report.scan.status).toBe('success');
    expect(report.scan.start_time).toBe(SAST_SCAN_TIME);
    expect(report.scan.end_time).toBe(SAST_SCAN_TIME);
    expect(report.scan.scanner.id).toBe(SAST_SCANNER_ID);
    expect(report.scan.analyzer.id).toBe(SAST_SCANNER_ID);
    expect(report.vulnerabilities).toHaveLength(1);
    const finding = report.vulnerabilities[0]!;
    expect(finding.name).toBe(UNLIMITED_APPROVAL_RISK);
    expect(finding.severity).toBe('Critical');
    expect(finding.category).toBe('sast');
    expect(finding.location).toEqual({ file: 'erc20_approve', start_line: 1 });
    expect(finding.message).toBe(
      `${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
    expect(finding.identifiers).toEqual([
      {
        type: 'tx-sim-risk_rule_id',
        name: UNLIMITED_APPROVAL_RISK,
        value: UNLIMITED_APPROVAL_RISK,
      },
    ]);
    expect(finding.id).toBe(
      sastVulnerabilityId(
        UNLIMITED_APPROVAL_RISK,
        'erc20_approve',
        finding.description
      )
    );
  });

  it('emits an empty vulnerabilities list for a clean report', () => {
    const report = parseReport(
      formatSastReport(generateJsonReportFromAny(CLEAN))
    );
    expect(report.vulnerabilities).toEqual([]);
  });

  it('emits an Info unsupported_payload for an unknown payload', () => {
    const report = parseReport(formatSastReport(null));
    expect(report.vulnerabilities).toHaveLength(1);
    expect(report.vulnerabilities[0]!.name).toBe('unsupported_payload');
    expect(report.vulnerabilities[0]!.severity).toBe('Info');
    expect(report.vulnerabilities[0]!.location.file).toBe('unknown');
    expect(report.vulnerabilities[0]!.description).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(parseReport(formatSastReport(undefined)).vulnerabilities[0]!.name).toBe(
      'unsupported_payload'
    );
  });

  it('keeps a reason with quotes, backslashes, and newlines as valid JSON', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom',
          severity: 'warn' as const,
          reason: 'a "b" \\ c\n;d',
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const text = formatSastReport(tampered);
    const parsed = parseReport(text);
    expect(parsed.vulnerabilities).toHaveLength(1);
    expect(parsed.vulnerabilities[0]!.severity).toBe('Medium');
    expect(parsed.vulnerabilities[0]!.message).toBe('custom: a "b" \\ c\n;d');
    expect(text).toContain('\\n');
    expect(text).toContain('\\"');
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const parsed = parseReport(formatSastReport(stripped));
    expect(parsed.vulnerabilities[0]!.name).toBe(BURN_TO_ZERO_ADDRESS_RISK);
    expect(parsed.vulnerabilities[0]!.severity).toBe('Medium');
    expect(parsed.vulnerabilities[0]!.description).toContain(
      RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]
    );
  });
});

describe('formatSastBatch', () => {
  it('uses a payload-N file and keeps clean reports silent', () => {
    const report = parseReport(
      formatSastBatch([
        generateJsonReportFromAny(HIGH),
        null,
        generateJsonReportFromAny(CLEAN),
        generateJsonReportFromAny(WARN),
      ])
    );
    expect(report.vulnerabilities.map((item) => item.name)).toEqual([
      UNLIMITED_APPROVAL_RISK,
      'unsupported_payload',
      BURN_TO_ZERO_ADDRESS_RISK,
    ]);
    expect(report.vulnerabilities.map((item) => item.location.file)).toEqual([
      'payload 1',
      'payload 2',
      'payload 4',
    ]);
  });

  it('emits an empty vulnerabilities list for an empty batch', () => {
    const report = parseReport(formatSastBatch([]));
    expect(report.vulnerabilities).toEqual([]);
  });
});

describe('formatSastDiff', () => {
  it('lists only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const report = parseReport(formatSastDiff(diffReports(baseline, candidate)));
    expect(report.vulnerabilities).toHaveLength(1);
    expect(report.vulnerabilities[0]!.name).toBe(UNLIMITED_APPROVAL_RISK);
    expect(report.vulnerabilities[0]!.location.file).toBe('diff');
    expect(report.vulnerabilities[0]!.severity).toBe('Critical');
  });

  it('emits an empty vulnerabilities list when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const parsed = parseReport(formatSastDiff(diffReports(report, report)));
    expect(parsed.vulnerabilities).toEqual([]);
  });
});
