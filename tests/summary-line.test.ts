import { describe, it, expect } from 'vitest';
import {
  formatBatchSummaryLines,
  formatBatchText,
  formatDiffSummaryLine,
  formatSummaryLine,
  generateJsonReportFromAny,
} from '../src';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './e2e/fixtures';

describe('formatSummaryLine', () => {
  it('names the severity, the count, and each risk id', () => {
    const report = generateJsonReportFromAny(approveCalldata(ROUTER, MAX_UINT));
    expect(report).not.toBeNull();
    const line = formatSummaryLine(report);
    expect(line.startsWith(`high ${report!.risks.length} `)).toBe(true);
    expect(line).toContain('unlimited_approval');
    expect(line.split('\n')).toHaveLength(1);
  });

  it('uses the singular for one risk', () => {
    const report = generateJsonReportFromAny(transferCalldata('0'.repeat(40), '1'));
    expect(report!.risks).toEqual(['burn_to_zero_address']);
    expect(formatSummaryLine(report)).toBe('warn 1 risk: burn_to_zero_address');
  });

  it('prints a clean report as info with no ids', () => {
    const report = generateJsonReportFromAny(approveCalldata(ROUTER, '64'));
    expect(report!.risks).toEqual([]);
    expect(formatSummaryLine(report)).toBe('info 0 risks');
  });

  it('reports a payload no decoder claims as unknown', () => {
    expect(formatSummaryLine(null)).toBe('unknown, not checked');
  });
});

describe('formatBatchSummaryLines', () => {
  it('numbers each report and totals the worst severity', () => {
    const high = generateJsonReportFromAny(approveCalldata(ROUTER, MAX_UINT));
    const warn = generateJsonReportFromAny(transferCalldata('0'.repeat(40), '1'));
    const lines = formatBatchSummaryLines([high, warn, null]);
    expect(lines[0]).toBe('1 high 1 risk: unlimited_approval');
    expect(lines[1]).toBe('2 warn 1 risk: burn_to_zero_address');
    expect(lines[2]).toBe('3 unknown, not checked');
    expect(lines[3]).toBe('batch 3 reports, worst high, 2 risks, 1 not checked');
  });
});

describe('formatBatchText', () => {
  it('separates each analysis with a --- i/n --- heading', () => {
    const high = generateJsonReportFromAny(approveCalldata(ROUTER, MAX_UINT));
    const lines = formatBatchText([high, null]);
    expect(lines[0]).toBe('--- 1/2 ---');
    expect(lines.join('\n')).toContain('Detected: ERC-20 approve');
    expect(lines.join('\n')).toContain('--- 2/2 ---');
    expect(lines.join('\n')).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
  });
});

describe('formatDiffSummaryLine', () => {
  it('lists added risk ids, or zero when the candidate adds none', () => {
    expect(formatDiffSummaryLine([])).toBe('added 0 risks');
    expect(formatDiffSummaryLine(['burn_to_zero_address'])).toBe(
      'added 1 risk: burn_to_zero_address'
    );
    expect(formatDiffSummaryLine(['unlimited_approval', 'approval_to_eoa'])).toBe(
      'added 2 risks: unlimited_approval, approval_to_eoa'
    );
  });
});
