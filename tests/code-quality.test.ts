import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  codeQualityFingerprint,
  codeQualitySeverityFor,
  formatCodeQualityBatch,
  formatCodeQualityDiff,
  formatCodeQualityReport,
  type CodeQualityIssue,
} from '../src/codeQuality';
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

function parseIssues(text: string): CodeQualityIssue[] {
  expect(text.endsWith('\n')).toBe(true);
  const parsed: unknown = JSON.parse(text);
  expect(Array.isArray(parsed)).toBe(true);
  return parsed as CodeQualityIssue[];
}

describe('codeQualitySeverityFor', () => {
  it('maps high to major, warn to minor, and info to info', () => {
    expect(codeQualitySeverityFor('high')).toBe('major');
    expect(codeQualitySeverityFor('warn')).toBe('minor');
    expect(codeQualitySeverityFor('info')).toBe('info');
  });
});

describe('codeQualityFingerprint', () => {
  it('is a stable 64-char hex digest that changes when the path does', () => {
    const a = codeQualityFingerprint('unlimited_approval', 'erc20_approve', 'x');
    const b = codeQualityFingerprint('unlimited_approval', 'erc20_approve', 'x');
    const c = codeQualityFingerprint('unlimited_approval', 'payload 2', 'x');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(c).not.toBe(a);
  });
});

describe('formatCodeQualityReport', () => {
  it('emits one issue per risk on an unlimited approval', () => {
    const issues = parseIssues(
      formatCodeQualityReport(generateJsonReportFromAny(HIGH))
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]!.check_name).toBe(UNLIMITED_APPROVAL_RISK);
    expect(issues[0]!.severity).toBe('major');
    expect(issues[0]!.location).toEqual({
      path: 'erc20_approve',
      lines: { begin: 1 },
    });
    expect(issues[0]!.description).toBe(
      `${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
    expect(issues[0]!.fingerprint).toBe(
      codeQualityFingerprint(
        UNLIMITED_APPROVAL_RISK,
        'erc20_approve',
        issues[0]!.description
      )
    );
  });

  it('emits an empty array for a clean report', () => {
    const text = formatCodeQualityReport(generateJsonReportFromAny(CLEAN));
    expect(text).toBe('[]\n');
  });

  it('emits an info-level unsupported_payload for an unknown payload', () => {
    const issues = parseIssues(formatCodeQualityReport(null));
    expect(issues).toHaveLength(1);
    expect(issues[0]!.check_name).toBe('unsupported_payload');
    expect(issues[0]!.severity).toBe('info');
    expect(issues[0]!.location.path).toBe('unknown');
    expect(issues[0]!.description).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(parseIssues(formatCodeQualityReport(undefined))[0]!.check_name).toBe(
      'unsupported_payload'
    );
  });

  it('keeps JSON valid when a reason contains quotes and newlines', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom',
          severity: 'warn' as const,
          reason: 'a "b"\n<c>',
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const issues = parseIssues(formatCodeQualityReport(tampered));
    expect(issues[0]!.severity).toBe('minor');
    expect(issues[0]!.description).toBe('custom: a "b"\n<c>');
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const issues = parseIssues(formatCodeQualityReport(stripped));
    expect(issues[0]!.check_name).toBe(BURN_TO_ZERO_ADDRESS_RISK);
    expect(issues[0]!.severity).toBe('minor');
    expect(issues[0]!.description).toContain(
      RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]
    );
  });
});

describe('formatCodeQualityBatch', () => {
  it('uses a payload-N path and skips clean reports', () => {
    const issues = parseIssues(
      formatCodeQualityBatch([
        generateJsonReportFromAny(HIGH),
        null,
        generateJsonReportFromAny(CLEAN),
        generateJsonReportFromAny(WARN),
      ])
    );
    expect(issues.map((issue) => issue.location.path)).toEqual([
      'payload 1',
      'payload 2',
      'payload 4',
    ]);
    expect(issues[0]!.check_name).toBe(UNLIMITED_APPROVAL_RISK);
    expect(issues[1]!.check_name).toBe('unsupported_payload');
    expect(issues[2]!.check_name).toBe(BURN_TO_ZERO_ADDRESS_RISK);
  });
});

describe('formatCodeQualityDiff', () => {
  it('emits only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const issues = parseIssues(
      formatCodeQualityDiff(diffReports(baseline, candidate))
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]!.check_name).toBe(UNLIMITED_APPROVAL_RISK);
    expect(issues[0]!.location.path).toBe('diff');
    expect(issues[0]!.severity).toBe('major');
  });

  it('emits an empty array when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    expect(formatCodeQualityDiff(diffReports(report, report))).toBe('[]\n');
  });
});
