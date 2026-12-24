import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  SONAR_ENGINE_ID,
  formatSonarBatch,
  formatSonarDiff,
  formatSonarReport,
  sonarSeverityFor,
  type SonarReport,
} from '../src/sonar';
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

function parseReport(text: string): SonarReport {
  expect(text.endsWith('\n')).toBe(true);
  const parsed: unknown = JSON.parse(text);
  expect(parsed).toEqual(expect.objectContaining({ issues: expect.any(Array) }));
  return parsed as SonarReport;
}

describe('sonarSeverityFor', () => {
  it('maps high to CRITICAL, warn to MAJOR, and info to INFO', () => {
    expect(sonarSeverityFor('high')).toBe('CRITICAL');
    expect(sonarSeverityFor('warn')).toBe('MAJOR');
    expect(sonarSeverityFor('info')).toBe('INFO');
  });
});

describe('formatSonarReport', () => {
  it('emits one CRITICAL vulnerability for an unlimited approval', () => {
    const report = parseReport(
      formatSonarReport(generateJsonReportFromAny(HIGH))
    );
    expect(report.issues).toHaveLength(1);
    const issue = report.issues[0]!;
    expect(issue.engineId).toBe(SONAR_ENGINE_ID);
    expect(issue.ruleId).toBe(UNLIMITED_APPROVAL_RISK);
    expect(issue.severity).toBe('CRITICAL');
    expect(issue.type).toBe('VULNERABILITY');
    expect(issue.primaryLocation).toEqual({
      message: `${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`,
      filePath: 'erc20_approve',
      textRange: { startLine: 1 },
    });
  });

  it('emits an empty issues list for a clean report', () => {
    const text = formatSonarReport(generateJsonReportFromAny(CLEAN));
    expect(text).toBe('{\n  "issues": []\n}\n');
  });

  it('emits an INFO unsupported_payload for an unknown payload', () => {
    const report = parseReport(formatSonarReport(null));
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]!.ruleId).toBe('unsupported_payload');
    expect(report.issues[0]!.severity).toBe('INFO');
    expect(report.issues[0]!.type).toBe('VULNERABILITY');
    expect(report.issues[0]!.primaryLocation.filePath).toBe('unknown');
    expect(report.issues[0]!.primaryLocation.message).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(parseReport(formatSonarReport(undefined)).issues[0]!.ruleId).toBe(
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
    const text = formatSonarReport(tampered);
    const parsed = parseReport(text);
    expect(parsed.issues).toHaveLength(1);
    expect(parsed.issues[0]!.severity).toBe('MAJOR');
    expect(parsed.issues[0]!.primaryLocation.message).toBe(
      'custom: a "b" \\ c\n;d'
    );
    expect(text).toContain('\\n');
    expect(text).toContain('\\"');
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const parsed = parseReport(formatSonarReport(stripped));
    expect(parsed.issues[0]!.ruleId).toBe(BURN_TO_ZERO_ADDRESS_RISK);
    expect(parsed.issues[0]!.severity).toBe('MAJOR');
    expect(parsed.issues[0]!.primaryLocation.message).toContain(
      RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]
    );
  });
});

describe('formatSonarBatch', () => {
  it('uses a payload-N filePath and keeps clean reports silent', () => {
    const report = parseReport(
      formatSonarBatch([
        generateJsonReportFromAny(HIGH),
        null,
        generateJsonReportFromAny(CLEAN),
        generateJsonReportFromAny(WARN),
      ])
    );
    expect(report.issues.map((issue) => issue.ruleId)).toEqual([
      UNLIMITED_APPROVAL_RISK,
      'unsupported_payload',
      BURN_TO_ZERO_ADDRESS_RISK,
    ]);
    expect(report.issues.map((issue) => issue.primaryLocation.filePath)).toEqual([
      'payload 1',
      'payload 2',
      'payload 4',
    ]);
  });

  it('emits an empty issues list for an empty batch', () => {
    const text = formatSonarBatch([]);
    expect(text).toBe('{\n  "issues": []\n}\n');
  });
});

describe('formatSonarDiff', () => {
  it('lists only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const report = parseReport(
      formatSonarDiff(diffReports(baseline, candidate))
    );
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]!.ruleId).toBe(UNLIMITED_APPROVAL_RISK);
    expect(report.issues[0]!.primaryLocation.filePath).toBe('diff');
    expect(report.issues[0]!.severity).toBe('CRITICAL');
  });

  it('emits an empty issues list when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const text = formatSonarDiff(diffReports(report, report));
    expect(text).toBe('{\n  "issues": []\n}\n');
  });
});
