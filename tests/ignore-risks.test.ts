import { describe, it, expect } from 'vitest';
import { parseIgnoreList, withoutRisks } from '../src/ignoreRisks';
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
