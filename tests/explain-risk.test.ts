import { describe, it, expect } from 'vitest';
import {
  explainRisk,
  KNOWN_RISK_IDS,
  reasonForRisk,
  severityForRisk,
  UNLIMITED_APPROVAL_RISK,
  BURN_TO_ZERO_ADDRESS_RISK,
} from '../src/risks';

describe('explainRisk', () => {
  it('returns the id with its severity and reason', () => {
    expect(explainRisk(UNLIMITED_APPROVAL_RISK)).toEqual({
      id: UNLIMITED_APPROVAL_RISK,
      reason: reasonForRisk(UNLIMITED_APPROVAL_RISK),
      severity: 'high',
    });
    expect(explainRisk(BURN_TO_ZERO_ADDRESS_RISK).severity).toBe('warn');
  });

  it('accepts spaces and upper case', () => {
    expect(explainRisk(`  ${UNLIMITED_APPROVAL_RISK.toUpperCase()} `).id).toBe(UNLIMITED_APPROVAL_RISK);
  });

  it('works for every known id', () => {
    for (const id of KNOWN_RISK_IDS) {
      const detail = explainRisk(id);
      expect(detail.severity).toBe(severityForRisk(id));
      expect(detail.reason.length).toBeGreaterThan(10);
    }
  });

  it('rejects an unknown id and lists the known ones', () => {
    expect(() => explainRisk('unlimited_aproval')).toThrow(/Unknown risk id "unlimited_aproval"/);
    expect(() => explainRisk('unlimited_aproval')).toThrow(/unlimited_approval/);
  });

  it('rejects an empty id', () => {
    expect(() => explainRisk('   ')).toThrow(/needs a risk id/);
  });
});
