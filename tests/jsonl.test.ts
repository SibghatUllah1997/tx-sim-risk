import { describe, it, expect } from 'vitest';
import { stringifyJsonl } from '../src/jsonl';

describe('stringifyJsonl', () => {
  it('prints a single value as one compact line with a trailing newline', () => {
    expect(stringifyJsonl({ type: 'unknown', risks: [] })).toBe(
      '{"type":"unknown","risks":[]}\n'
    );
    expect(stringifyJsonl(42)).toBe('42\n');
    expect(stringifyJsonl('ok')).toBe('"ok"\n');
  });

  it('prints each array element on its own line instead of a wrapping array', () => {
    const text = stringifyJsonl([
      { type: 'erc20_approve', risks: ['unlimited_approval'] },
      { type: 'unknown', risks: [] },
    ]);
    const lines = text.trimEnd().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]!)).toEqual({
      type: 'erc20_approve',
      risks: ['unlimited_approval'],
    });
    expect(JSON.parse(lines[1]!)).toEqual({ type: 'unknown', risks: [] });
    expect(text.endsWith('\n')).toBe(true);
    expect(text.includes('\n  ')).toBe(false);
    expect(text.startsWith('[')).toBe(false);
  });

  it('prints an empty array as an empty string', () => {
    expect(stringifyJsonl([])).toBe('');
  });

  it('keeps nested objects on one line', () => {
    const text = stringifyJsonl({
      payload: { spender: '0x' + '11'.repeat(20), amount: '1' },
    });
    expect(text.split('\n')).toEqual([
      '{"payload":{"spender":"0x1111111111111111111111111111111111111111","amount":"1"}}',
      '',
    ]);
  });
});
