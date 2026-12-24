import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  RDJSON_SOURCE,
  formatRdjsonBatch,
  formatRdjsonDiff,
  formatRdjsonReport,
  rdjsonSeverityFor,
  type RdjsonResult,
} from '../src/rdjson';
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

function parseResult(text: string): RdjsonResult {
  expect(text.endsWith('\n')).toBe(true);
  const parsed: unknown = JSON.parse(text);
  expect(parsed).toEqual(expect.objectContaining({ source: RDJSON_SOURCE }));
  return parsed as RdjsonResult;
}

describe('rdjsonSeverityFor', () => {
  it('maps high to ERROR, warn to WARNING, and info to INFO', () => {
    expect(rdjsonSeverityFor('high')).toBe('ERROR');
    expect(rdjsonSeverityFor('warn')).toBe('WARNING');
    expect(rdjsonSeverityFor('info')).toBe('INFO');
  });
});

describe('formatRdjsonReport', () => {
  it('emits one ERROR diagnostic for an unlimited approval', () => {
    const result = parseResult(
      formatRdjsonReport(generateJsonReportFromAny(HIGH))
    );
    expect(result.diagnostics).toHaveLength(1);
    const diagnostic = result.diagnostics[0]!;
    expect(diagnostic.severity).toBe('ERROR');
    expect(diagnostic.code).toEqual({ value: UNLIMITED_APPROVAL_RISK });
    expect(diagnostic.location).toEqual({
      path: 'erc20_approve',
      range: { start: { line: 1, column: 1 } },
    });
    expect(diagnostic.message).toBe(
      `${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
  });

  it('emits an empty diagnostics list for a clean report', () => {
    const result = parseResult(
      formatRdjsonReport(generateJsonReportFromAny(CLEAN))
    );
    expect(result.diagnostics).toEqual([]);
  });

  it('emits an INFO unsupported_payload for an unknown payload', () => {
    const result = parseResult(formatRdjsonReport(null));
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]!.code).toEqual({
      value: 'unsupported_payload',
    });
    expect(result.diagnostics[0]!.severity).toBe('INFO');
    expect(result.diagnostics[0]!.location.path).toBe('unknown');
    expect(result.diagnostics[0]!.message).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(parseResult(formatRdjsonReport(undefined)).diagnostics[0]!.code.value).toBe(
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
    const text = formatRdjsonReport(tampered);
    const result = parseResult(text);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]!.severity).toBe('WARNING');
    expect(result.diagnostics[0]!.message).toBe('custom: a "b" \\ c\n;d');
    expect(text).toContain('\\n');
    expect(text).toContain('\\"');
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const result = parseResult(formatRdjsonReport(stripped));
    expect(result.diagnostics[0]!.code.value).toBe(BURN_TO_ZERO_ADDRESS_RISK);
    expect(result.diagnostics[0]!.severity).toBe('WARNING');
    expect(result.diagnostics[0]!.message).toContain(
      RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]
    );
  });
});

describe('formatRdjsonBatch', () => {
  it('uses a payload-N path and keeps clean reports silent', () => {
    const result = parseResult(
      formatRdjsonBatch([
        generateJsonReportFromAny(HIGH),
        null,
        generateJsonReportFromAny(CLEAN),
        generateJsonReportFromAny(WARN),
      ])
    );
    expect(result.diagnostics.map((d) => d.code.value)).toEqual([
      UNLIMITED_APPROVAL_RISK,
      'unsupported_payload',
      BURN_TO_ZERO_ADDRESS_RISK,
    ]);
    expect(result.diagnostics.map((d) => d.location.path)).toEqual([
      'payload 1',
      'payload 2',
      'payload 4',
    ]);
  });

  it('emits an empty diagnostics list for an empty batch', () => {
    const result = parseResult(formatRdjsonBatch([]));
    expect(result.diagnostics).toEqual([]);
  });
});

describe('formatRdjsonDiff', () => {
  it('lists only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const result = parseResult(
      formatRdjsonDiff(diffReports(baseline, candidate))
    );
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]!.code.value).toBe(UNLIMITED_APPROVAL_RISK);
    expect(result.diagnostics[0]!.location.path).toBe('diff');
    expect(result.diagnostics[0]!.severity).toBe('ERROR');
  });

  it('emits an empty diagnostics list when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const result = parseResult(formatRdjsonDiff(diffReports(report, report)));
    expect(result.diagnostics).toEqual([]);
  });
});
