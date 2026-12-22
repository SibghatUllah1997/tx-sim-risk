import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  escapeGccMessage,
  formatGccBatch,
  formatGccDiff,
  formatGccReport,
  gccKindFor,
} from '../src/gcc';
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

describe('gccKindFor', () => {
  it('maps high to error, warn to warning, and info to note', () => {
    expect(gccKindFor('high')).toBe('error');
    expect(gccKindFor('warn')).toBe('warning');
    expect(gccKindFor('info')).toBe('note');
  });
});

describe('escapeGccMessage', () => {
  it('collapses newlines so a matcher sees one diagnostic', () => {
    expect(escapeGccMessage('plain')).toBe('plain');
    expect(escapeGccMessage('a\nb')).toBe('a b');
    expect(escapeGccMessage('a\r\nb\rc')).toBe('a b c');
  });
});

describe('formatGccReport', () => {
  it('emits one error for an unlimited approval', () => {
    const text = formatGccReport(generateJsonReportFromAny(HIGH));
    expect(text.startsWith('erc20_approve:1:1: error: ')).toBe(true);
    expect(text).toContain(
      `${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
    expect(text.endsWith('\n')).toBe(true);
    expect(text).not.toContain('unsupported_payload');
  });

  it('prints nothing for a clean report', () => {
    expect(formatGccReport(generateJsonReportFromAny(CLEAN))).toBe('');
  });

  it('emits a note-level unsupported_payload for an unknown payload', () => {
    const text = formatGccReport(null);
    expect(text).toBe(
      'unknown:1:1: note: unsupported_payload: Unsupported or unknown transaction data for current decoders.\n'
    );
    expect(formatGccReport(undefined)).toContain('unsupported_payload');
  });

  it('collapses a reason that contains newlines', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom',
          severity: 'warn' as const,
          reason: 'line1\nline2',
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const text = formatGccReport(tampered);
    expect(text).toBe('erc20_approve:1:1: warning: custom: line1 line2\n');
    expect(text.split('\n')).toEqual([
      'erc20_approve:1:1: warning: custom: line1 line2',
      '',
    ]);
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const text = formatGccReport(stripped);
    expect(text).toContain(':1:1: warning: ');
    expect(text).toContain(`${BURN_TO_ZERO_ADDRESS_RISK}: `);
    expect(text).toContain(RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]);
  });
});

describe('formatGccBatch', () => {
  it('uses a payload-N file field and skips clean reports', () => {
    const text = formatGccBatch([
      generateJsonReportFromAny(HIGH),
      null,
      generateJsonReportFromAny(CLEAN),
      generateJsonReportFromAny(WARN),
    ]);
    expect(text).toContain(`payload 1:1:1: error: ${UNLIMITED_APPROVAL_RISK}:`);
    expect(text).toContain('payload 2:1:1: note: unsupported_payload:');
    expect(text).not.toContain('payload 3:');
    expect(text).toContain(`payload 4:1:1: warning: ${BURN_TO_ZERO_ADDRESS_RISK}:`);
  });
});

describe('formatGccDiff', () => {
  it('prints only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const text = formatGccDiff(diffReports(baseline, candidate));
    expect(text).toContain(`diff:1:1: error: ${UNLIMITED_APPROVAL_RISK}:`);
  });

  it('prints nothing when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    expect(formatGccDiff(diffReports(report, report))).toBe('');
  });
});
