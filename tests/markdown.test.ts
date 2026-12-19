import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  escapeMarkdownCell,
  formatMarkdownBatch,
  formatMarkdownDiff,
  formatMarkdownReport,
} from '../src/markdown';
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

describe('escapeMarkdownCell', () => {
  it('escapes pipes, backslashes, newlines, and angle brackets', () => {
    expect(escapeMarkdownCell('a|b')).toBe('a\\|b');
    expect(escapeMarkdownCell('a\\b')).toBe('a\\\\b');
    expect(escapeMarkdownCell('line1\nline2')).toBe('line1 line2');
    expect(escapeMarkdownCell('line1\r\nline2')).toBe('line1 line2');
    expect(escapeMarkdownCell('<script>')).toBe('&lt;script&gt;');
    expect(escapeMarkdownCell('plain text')).toBe('plain text');
  });
});

describe('formatMarkdownReport', () => {
  it('prints a findings table for an unlimited approval', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const md = formatMarkdownReport(report);
    expect(md.startsWith('# tx-sim-risk\n')).toBe(true);
    expect(md.endsWith('\n')).toBe(true);
    expect(md).toContain('- Type: `erc20_approve`');
    expect(md).toContain('- Severity: **high**');
    expect(md).toContain('- Risks: 1');
    expect(md).toContain('| Severity | Id | Reason |');
    expect(md).toContain(`| high | \`${UNLIMITED_APPROVAL_RISK}\` | ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]} |`);
    expect(md).not.toContain('No findings.');
  });

  it('says no findings on a clean report instead of an empty table', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    expect(report.risks).toEqual([]);
    const md = formatMarkdownReport(report);
    expect(md).toContain('- Severity: info');
    expect(md).toContain('- Risks: 0');
    expect(md).toContain('No findings.');
    expect(md).not.toContain('| high |');
  });

  it('renders an unknown payload without throwing', () => {
    expect(formatMarkdownReport(null)).toContain('- Type: `unknown`');
    expect(formatMarkdownReport(undefined)).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(formatMarkdownReport(null)).toContain('- Risks: 0');
  });

  it('honors a custom title and falls back to describeRisks', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = {
      ...report,
      riskDetails: [],
    } as JsonReport;
    const md = formatMarkdownReport(stripped, 'job summary');
    expect(md.startsWith('# job summary\n')).toBe(true);
    expect(md).toContain(`\`${BURN_TO_ZERO_ADDRESS_RISK}\``);
    expect(md).toContain(RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]);
    expect(md).toContain('- Severity: warn');
    expect(md).not.toContain('**warn**');
  });

  it('keeps a pipe or angle bracket in a reason inside one table row', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom',
          severity: 'warn' as const,
          reason: 'a | b\n<script>',
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const md = formatMarkdownReport(tampered);
    const row = md
      .trimEnd()
      .split('\n')
      .find((line) => line.startsWith('| warn |'));
    expect(row).toBe('| warn | `custom` | a \\| b &lt;script&gt; |');
  });
});

describe('formatMarkdownBatch', () => {
  it('numbers each payload and rolls up the worst severity', () => {
    const high = generateJsonReportFromAny(HIGH);
    const warn = generateJsonReportFromAny(WARN);
    const md = formatMarkdownBatch([high, null, warn]);
    expect(md).toContain('# tx-sim-risk batch');
    expect(md).toContain('- Reports: 3 reports');
    expect(md).toContain('- Worst: **high**');
    expect(md).toContain('- Risks: 2');
    expect(md).toContain('## 1. erc20_approve');
    expect(md).toContain('## 2. unknown');
    expect(md).toContain('Unsupported or unknown transaction data');
    expect(md).toContain('## 3. erc20_transfer');
    expect(md).toContain(`\`${UNLIMITED_APPROVAL_RISK}\``);
    expect(md).toContain(`\`${BURN_TO_ZERO_ADDRESS_RISK}\``);
  });

  it('uses the singular report noun for a one-item batch', () => {
    const md = formatMarkdownBatch([generateJsonReportFromAny(CLEAN)]);
    expect(md).toContain('- Reports: 1 report');
    expect(md).toContain('- Worst: info');
    expect(md).toContain('## 1. erc20_approve');
    expect(md).toContain('No findings.');
  });
});

describe('formatMarkdownDiff', () => {
  it('tables the risks the candidate adds and the amount change', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const md = formatMarkdownDiff(diffReports(baseline, candidate));
    expect(md).toContain('# tx-sim-risk diff');
    expect(md).toContain('- Type: `erc20_approve` -> `erc20_approve`');
    expect(md).toContain('- Severity: info -> **high**');
    expect(md).toContain('- Added risks: 1');
    expect(md).toContain('## Added risks');
    expect(md).toContain(`\`${UNLIMITED_APPROVAL_RISK}\``);
    expect(md).toContain('## Amount changes');
    expect(md).toContain('| Field | Before | After |');
    expect(md).toMatch(/\| amount \| 10 \| .+ \|/);
  });

  it('says none when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    const md = formatMarkdownDiff(diffReports(report, report));
    expect(md).toContain('- Added risks: 0');
    expect(md).toContain('No findings.');
    expect(md).toContain('## Added addresses');
    expect(md).toContain('None.');
  });
});
