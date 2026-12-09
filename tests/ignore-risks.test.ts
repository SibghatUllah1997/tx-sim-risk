import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseIgnoreFile, parseIgnoreList, withoutRisks } from '../src/ignoreRisks';
import { generateJsonReportFromAny } from '../src/report';
import { BURN_TO_ZERO_ADDRESS_RISK, UNLIMITED_APPROVAL_RISK } from '../src/risks';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './e2e/fixtures';

describe('parseIgnoreList', () => {
  it('splits on commas, trims, and drops repeats and blanks', () => {
    expect(
      parseIgnoreList(` ${UNLIMITED_APPROVAL_RISK}, ,${BURN_TO_ZERO_ADDRESS_RISK},${UNLIMITED_APPROVAL_RISK}`)
    ).toEqual([UNLIMITED_APPROVAL_RISK, BURN_TO_ZERO_ADDRESS_RISK]);
  });

  it('rejects an id the decoder never emits', () => {
    expect(() => parseIgnoreList('unlimited_aproval')).toThrow(/Unknown risk id "unlimited_aproval"/);
  });

  it('rejects an empty list', () => {
    expect(() => parseIgnoreList(' , ')).toThrow(/at least one risk id/);
  });
});

describe('parseIgnoreFile', () => {
  it('reads one id per line and skips comments and blank lines', () => {
    const text = [
      '# accepted for the router we deploy',
      UNLIMITED_APPROVAL_RISK,
      '',
      `${BURN_TO_ZERO_ADDRESS_RISK}  # known burn address`,
      '   ',
    ].join('\n');
    expect(parseIgnoreFile(text)).toEqual([UNLIMITED_APPROVAL_RISK, BURN_TO_ZERO_ADDRESS_RISK]);
  });

  it('handles CRLF line endings and repeated ids', () => {
    const text = `${UNLIMITED_APPROVAL_RISK}\r\n${UNLIMITED_APPROVAL_RISK}\r\n`;
    expect(parseIgnoreFile(text)).toEqual([UNLIMITED_APPROVAL_RISK]);
  });

  it('names the line of an unknown id', () => {
    const text = `# header\n${UNLIMITED_APPROVAL_RISK}\nunlimited_aproval\n`;
    expect(() => parseIgnoreFile(text)).toThrow(/Unknown risk id "unlimited_aproval" on line 3/);
  });

  it('rejects a file that only has comments', () => {
    expect(() => parseIgnoreFile('# nothing yet\n\n')).toThrow(/no risk ids/);
    expect(() => parseIgnoreFile('')).toThrow(/no risk ids/);
  });
});

describe('examples/ignore-risks.txt', () => {
  it('is a valid ignore file', () => {
    const text = readFileSync(join(__dirname, '..', 'examples', 'ignore-risks.txt'), 'utf8');
    expect(parseIgnoreFile(text)).toEqual([UNLIMITED_APPROVAL_RISK, BURN_TO_ZERO_ADDRESS_RISK]);
  });
});

describe('withoutRisks', () => {
  const high = generateJsonReportFromAny(approveCalldata(ROUTER, MAX_UINT))!;

  it('drops the risk, its detail, and lowers the severity', () => {
    expect(high.risks).toContain(UNLIMITED_APPROVAL_RISK);
    const out = withoutRisks(high, [UNLIMITED_APPROVAL_RISK]);
    expect(out.risks).not.toContain(UNLIMITED_APPROVAL_RISK);
    expect(out.riskDetails.map((d) => d.id)).toEqual(out.risks);
    expect(out.severity).not.toBe('high');
  });

  it('keeps the payload as it was', () => {
    const out = withoutRisks(high, [UNLIMITED_APPROVAL_RISK]);
    expect(out.type).toBe(high.type);
    expect(out.payload).toEqual(high.payload);
  });

  it('returns the same report when no listed id is present', () => {
    expect(withoutRisks(high, [BURN_TO_ZERO_ADDRESS_RISK])).toBe(high);
    expect(withoutRisks(high, [])).toBe(high);
  });

  it('leaves other risks and their severity alone', () => {
    const warn = generateJsonReportFromAny(transferCalldata('0'.repeat(40), '1'))!;
    const out = withoutRisks(warn, [UNLIMITED_APPROVAL_RISK]);
    expect(out).toBe(warn);
    expect(out.severity).toBe('warn');
  });
});
