import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  escapeMsbuildMessage,
  escapeMsbuildPath,
  formatMsbuildBatch,
  formatMsbuildDiff,
  formatMsbuildReport,
  msbuildKindFor,
} from '../src/msbuild';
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

describe('msbuildKindFor', () => {
  it('maps high to error, warn to warning, and info to message', () => {
    expect(msbuildKindFor('high')).toBe('error');
    expect(msbuildKindFor('warn')).toBe('warning');
    expect(msbuildKindFor('info')).toBe('message');
  });
});

describe('escapeMsbuildMessage', () => {
  it('collapses newlines so a matcher sees one diagnostic', () => {
    expect(escapeMsbuildMessage('plain')).toBe('plain');
    expect(escapeMsbuildMessage('a\nb')).toBe('a b');
    expect(escapeMsbuildMessage('a\r\nb\rc')).toBe('a b c');
  });
});

describe('escapeMsbuildPath', () => {
  it('replaces parentheses so file(line,col) stays parseable', () => {
    expect(escapeMsbuildPath('erc20_approve')).toBe('erc20_approve');
    expect(escapeMsbuildPath('a(b)c')).toBe('a_b_c');
    expect(escapeMsbuildPath('a\n(b)')).toBe('a _b_');
  });
});

describe('formatMsbuildReport', () => {
  it('emits one error for an unlimited approval', () => {
    const text = formatMsbuildReport(generateJsonReportFromAny(HIGH));
    expect(text.startsWith('erc20_approve(1,1): error unlimited_approval: ')).toBe(
      true
    );
    expect(text).toContain(RISK_REASONS[UNLIMITED_APPROVAL_RISK]);
    expect(text.endsWith('\n')).toBe(true);
    expect(text).not.toContain('unsupported_payload');
  });

  it('prints nothing for a clean report', () => {
    expect(formatMsbuildReport(generateJsonReportFromAny(CLEAN))).toBe('');
  });

  it('emits a message-level unsupported_payload for an unknown payload', () => {
    const text = formatMsbuildReport(null);
    expect(text).toBe(
      'unknown(1,1): message unsupported_payload: Unsupported or unknown transaction data for current decoders.\n'
    );
    expect(formatMsbuildReport(undefined)).toContain('unsupported_payload');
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
    const text = formatMsbuildReport(tampered);
    expect(text).toBe('erc20_approve(1,1): warning custom: line1 line2\n');
    expect(text.split('\n')).toEqual([
      'erc20_approve(1,1): warning custom: line1 line2',
      '',
    ]);
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const text = formatMsbuildReport(stripped);
    expect(text).toContain(
      `(1,1): warning ${BURN_TO_ZERO_ADDRESS_RISK}: ${RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]}`
    );
  });
});

describe('formatMsbuildBatch', () => {
  it('uses a payload-N file field and skips clean reports', () => {
    const text = formatMsbuildBatch([
      generateJsonReportFromAny(HIGH),
      null,
      generateJsonReportFromAny(CLEAN),
      generateJsonReportFromAny(WARN),
    ]);
    expect(text).toContain(
      `payload 1(1,1): error ${UNLIMITED_APPROVAL_RISK}:`
    );
    expect(text).toContain('payload 2(1,1): message unsupported_payload:');
    expect(text).not.toContain('payload 3(');
    expect(text).toContain(
      `payload 4(1,1): warning ${BURN_TO_ZERO_ADDRESS_RISK}:`
    );
  });
});

describe('formatMsbuildDiff', () => {
  it('prints only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const text = formatMsbuildDiff(diffReports(baseline, candidate));
    expect(text).toContain(`diff(1,1): error ${UNLIMITED_APPROVAL_RISK}:`);
  });

  it('prints nothing when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    expect(formatMsbuildDiff(diffReports(report, report))).toBe('');
  });
});
