import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  BITBUCKET_REPORTER,
  bitbucketExternalId,
  bitbucketSeverityFor,
  formatBitbucketBatch,
  formatBitbucketDiff,
  formatBitbucketReport,
  type BitbucketReport,
} from '../src/bitbucket';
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

function parseReport(text: string): BitbucketReport {
  expect(text.endsWith('\n')).toBe(true);
  const parsed: unknown = JSON.parse(text);
  expect(parsed).toEqual(
    expect.objectContaining({
      title: BITBUCKET_REPORTER,
      report_type: 'SECURITY',
      annotations: expect.any(Array),
    })
  );
  return parsed as BitbucketReport;
}

describe('bitbucketSeverityFor', () => {
  it('maps high to HIGH, warn to MEDIUM, and info to LOW', () => {
    expect(bitbucketSeverityFor('high')).toBe('HIGH');
    expect(bitbucketSeverityFor('warn')).toBe('MEDIUM');
    expect(bitbucketSeverityFor('info')).toBe('LOW');
  });
});

describe('bitbucketExternalId', () => {
  it('is a stable SHA-256 of title, path, and summary', () => {
    const a = bitbucketExternalId('unlimited_approval', 'erc20_approve', 'msg');
    const b = bitbucketExternalId('unlimited_approval', 'erc20_approve', 'msg');
    const c = bitbucketExternalId('unlimited_approval', 'payload 1', 'msg');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(c).not.toBe(a);
  });
});

describe('formatBitbucketReport', () => {
  it('emits one HIGH vulnerability for an unlimited approval', () => {
    const report = parseReport(
      formatBitbucketReport(generateJsonReportFromAny(HIGH))
    );
    expect(report.result).toBe('FAILED');
    expect(report.details).toBe('1 finding');
    expect(report.data).toEqual([
      { title: 'Findings', type: 'NUMBER', value: 1 },
    ]);
    expect(report.annotations).toHaveLength(1);
    const annotation = report.annotations[0]!;
    expect(annotation.title).toBe(UNLIMITED_APPROVAL_RISK);
    expect(annotation.severity).toBe('HIGH');
    expect(annotation.annotation_type).toBe('VULNERABILITY');
    expect(annotation.path).toBe('erc20_approve');
    expect(annotation.line).toBe(1);
    expect(annotation.summary).toBe(
      `${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
    expect(annotation.external_id).toBe(
      bitbucketExternalId(
        UNLIMITED_APPROVAL_RISK,
        'erc20_approve',
        annotation.summary
      )
    );
  });

  it('emits PASSED with empty annotations for a clean report', () => {
    const report = parseReport(
      formatBitbucketReport(generateJsonReportFromAny(CLEAN))
    );
    expect(report.result).toBe('PASSED');
    expect(report.details).toBe('0 findings');
    expect(report.annotations).toEqual([]);
    expect(report.data).toEqual([
      { title: 'Findings', type: 'NUMBER', value: 0 },
    ]);
  });

  it('emits a LOW unsupported_payload for an unknown payload', () => {
    const report = parseReport(formatBitbucketReport(null));
    expect(report.result).toBe('FAILED');
    expect(report.annotations).toHaveLength(1);
    expect(report.annotations[0]!.title).toBe('unsupported_payload');
    expect(report.annotations[0]!.severity).toBe('LOW');
    expect(report.annotations[0]!.path).toBe('unknown');
    expect(report.annotations[0]!.summary).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(
      parseReport(formatBitbucketReport(undefined)).annotations[0]!.title
    ).toBe('unsupported_payload');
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
    const text = formatBitbucketReport(tampered);
    const parsed = parseReport(text);
    expect(parsed.annotations).toHaveLength(1);
    expect(parsed.annotations[0]!.severity).toBe('MEDIUM');
    expect(parsed.annotations[0]!.summary).toBe('custom: a "b" \\ c\n;d');
    expect(text).toContain('\\n');
    expect(text).toContain('\\"');
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const parsed = parseReport(formatBitbucketReport(stripped));
    expect(parsed.annotations[0]!.title).toBe(BURN_TO_ZERO_ADDRESS_RISK);
    expect(parsed.annotations[0]!.severity).toBe('MEDIUM');
    expect(parsed.annotations[0]!.summary).toContain(
      RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]
    );
  });
});

describe('formatBitbucketBatch', () => {
  it('uses a payload-N path and keeps clean reports silent', () => {
    const report = parseReport(
      formatBitbucketBatch([
        generateJsonReportFromAny(HIGH),
        null,
        generateJsonReportFromAny(CLEAN),
        generateJsonReportFromAny(WARN),
      ])
    );
    expect(report.details).toBe('3 findings');
    expect(report.result).toBe('FAILED');
    expect(report.annotations.map((item) => item.title)).toEqual([
      UNLIMITED_APPROVAL_RISK,
      'unsupported_payload',
      BURN_TO_ZERO_ADDRESS_RISK,
    ]);
    expect(report.annotations.map((item) => item.path)).toEqual([
      'payload 1',
      'payload 2',
      'payload 4',
    ]);
  });

  it('emits PASSED with empty annotations for an empty batch', () => {
    const report = parseReport(formatBitbucketBatch([]));
    expect(report.result).toBe('PASSED');
    expect(report.annotations).toEqual([]);
  });
});

describe('formatBitbucketDiff', () => {
  it('lists only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const report = parseReport(
      formatBitbucketDiff(diffReports(baseline, candidate))
    );
    expect(report.annotations).toHaveLength(1);
    expect(report.annotations[0]!.title).toBe(UNLIMITED_APPROVAL_RISK);
    expect(report.annotations[0]!.path).toBe('diff');
    expect(report.annotations[0]!.severity).toBe('HIGH');
  });

  it('emits PASSED with empty annotations when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const parsed = parseReport(formatBitbucketDiff(diffReports(report, report)));
    expect(parsed.result).toBe('PASSED');
    expect(parsed.annotations).toEqual([]);
  });
});
