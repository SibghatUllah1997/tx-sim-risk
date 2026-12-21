import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  escapeCsvField,
  formatCsvBatch,
  formatCsvDiff,
  formatCsvReport,
} from '../src/csv';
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

describe('escapeCsvField', () => {
  it('leaves plain text alone and quotes commas, quotes, and newlines', () => {
    expect(escapeCsvField('plain text')).toBe('plain text');
    expect(escapeCsvField('a,b')).toBe('"a,b"');
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvField('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCsvField('line1\r\nline2')).toBe('"line1\r\nline2"');
  });
});

describe('formatCsvReport', () => {
  it('prints a findings row for an unlimited approval', () => {
    const csv = formatCsvReport(generateJsonReportFromAny(HIGH));
    expect(csv.startsWith('severity,id,reason\n')).toBe(true);
    expect(csv.endsWith('\n')).toBe(true);
    expect(csv).toContain(
      `high,${UNLIMITED_APPROVAL_RISK},${escapeCsvField(RISK_REASONS[UNLIMITED_APPROVAL_RISK])}`
    );
    expect(csv).not.toContain('unsupported_payload');
  });

  it('prints only the header for a clean report', () => {
    const csv = formatCsvReport(generateJsonReportFromAny(CLEAN));
    expect(csv).toBe('severity,id,reason\n');
  });

  it('emits one unsupported_payload row for an unknown payload', () => {
    const csv = formatCsvReport(null);
    expect(csv).toContain('info,unsupported_payload,');
    expect(csv).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(formatCsvReport(undefined)).toContain('unsupported_payload');
  });

  it('quotes a reason that contains a comma or quote so it stays one field', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom',
          severity: 'warn' as const,
          reason: 'a, "b"',
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const csv = formatCsvReport(tampered);
    expect(csv).toContain('warn,custom,"a, ""b"""');
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const csv = formatCsvReport(stripped);
    expect(csv).toContain(`warn,${BURN_TO_ZERO_ADDRESS_RISK},`);
    expect(csv).toContain(escapeCsvField(RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]));
  });
});

describe('formatCsvBatch', () => {
  it('numbers each payload and skips clean reports', () => {
    const csv = formatCsvBatch([
      generateJsonReportFromAny(HIGH),
      null,
      generateJsonReportFromAny(CLEAN),
      generateJsonReportFromAny(WARN),
    ]);
    expect(csv.startsWith('payload,severity,id,reason\n')).toBe(true);
    expect(csv).toContain(`1,high,${UNLIMITED_APPROVAL_RISK},`);
    expect(csv).toContain('2,info,unsupported_payload,');
    expect(csv).not.toContain('\n3,');
    expect(csv).toContain(`4,warn,${BURN_TO_ZERO_ADDRESS_RISK},`);
  });
});

describe('formatCsvDiff', () => {
  it('tables only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const csv = formatCsvDiff(diffReports(baseline, candidate));
    expect(csv).toContain(`high,${UNLIMITED_APPROVAL_RISK},`);
    expect(csv.startsWith('severity,id,reason\n')).toBe(true);
  });

  it('prints only the header when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    expect(formatCsvDiff(diffReports(report, report))).toBe(
      'severity,id,reason\n'
    );
  });
});
