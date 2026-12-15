import { describe, it, expect } from 'vitest';
import { KNOWN_RISK_IDS, formatRiskList, listKnownRisks } from '../src';

describe('formatRiskList', () => {
  it('starts with the count and groups risks by severity, highest first', () => {
    const lines = formatRiskList(listKnownRisks());
    expect(lines[0]).toBe(
      `${KNOWN_RISK_IDS.length} known risk ids (use with --ignore, --ignore-file or --only)`
    );
    const headings = lines.filter((l) => /^(high|warn|info) \(\d+\)$/.test(l));
    expect(headings.map((h) => h.split(' ')[0])).toEqual(['high', 'warn']);
  });

  it('prints one id: reason line for every known risk', () => {
    const lines = formatRiskList(listKnownRisks());
    for (const risk of listKnownRisks()) {
      expect(lines).toContain(`  ${risk.id}: ${risk.reason}`);
    }
    expect(lines.filter((l) => l.startsWith('  '))).toHaveLength(KNOWN_RISK_IDS.length);
  });

  it('counts each severity group and skips empty ones', () => {
    const lines = formatRiskList([
      { id: 'a_risk', severity: 'warn', reason: 'first' },
      { id: 'b_risk', severity: 'warn', reason: 'second' },
    ]);
    expect(lines).toEqual([
      '2 known risk ids (use with --ignore, --ignore-file or --only)',
      '',
      'warn (2)',
      '  a_risk: first',
      '  b_risk: second',
    ]);
  });

  it('uses the singular for one risk', () => {
    expect(formatRiskList([{ id: 'only', severity: 'high', reason: 'r' }])[0]).toBe(
      '1 known risk id (use with --ignore, --ignore-file or --only)'
    );
  });
});
