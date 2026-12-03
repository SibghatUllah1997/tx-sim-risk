import { describe, it, expect } from 'vitest';
import {
  BURN_TO_ZERO_ADDRESS_RISK,
  UNLIMITED_APPROVAL_RISK,
  highestSeverity,
  parseSeverity,
  severityAtLeast,
} from '../src';

describe('parseSeverity', () => {
  it('accepts the three levels in any case and ignores padding', () => {
    expect(parseSeverity('info')).toBe('info');
    expect(parseSeverity('WARN')).toBe('warn');
    expect(parseSeverity(' High ')).toBe('high');
  });

  it('rejects anything else with the allowed values in the message', () => {
    expect(() => parseSeverity('')).toThrow(/use info, warn, or high/);
    expect(() => parseSeverity('critical')).toThrow(/Unknown severity "critical"/);
  });
});

describe('severityAtLeast', () => {
  it('orders info below warn below high', () => {
    expect(severityAtLeast('high', 'warn')).toBe(true);
    expect(severityAtLeast('warn', 'warn')).toBe(true);
    expect(severityAtLeast('warn', 'high')).toBe(false);
    expect(severityAtLeast('info', 'warn')).toBe(false);
    expect(severityAtLeast('info', 'info')).toBe(true);
  });

  it('works with the roll-up of a risk list', () => {
    expect(severityAtLeast(highestSeverity([BURN_TO_ZERO_ADDRESS_RISK]), 'high')).toBe(false);
    expect(
      severityAtLeast(
        highestSeverity([BURN_TO_ZERO_ADDRESS_RISK, UNLIMITED_APPROVAL_RISK]),
        'high'
      )
    ).toBe(true);
    expect(severityAtLeast(highestSeverity([]), 'warn')).toBe(false);
  });
});
