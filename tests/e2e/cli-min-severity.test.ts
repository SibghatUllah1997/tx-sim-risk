import { describe, it, expect } from 'vitest';
import { runCli, runCliJson } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';
import { BURN_TO_ZERO_ADDRESS_RISK, UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const LIMITED = approveCalldata(ROUTER, '0a');

describe('CLI e2e: --min-severity', () => {
  it('hides a warn finding at high and rolls the severity up to info', () => {
    const before = runCliJson([WARN]);
    expect(before.risks).toContain(BURN_TO_ZERO_ADDRESS_RISK);
    const after = runCliJson([WARN, '--min-severity', 'high']);
    expect(after.risks).toEqual([]);
    expect(after.riskDetails).toEqual([]);
    expect(after.severity).toBe('info');
    expect(after.payload).toEqual(before.payload);
  });

  it('keeps a high finding at high', () => {
    const out = runCliJson([HIGH, '--min-severity', 'high']);
    expect(out.risks).toContain(UNLIMITED_APPROVAL_RISK);
    expect(out.severity).toBe('high');
  });

  it('keeps warn findings at warn, and info or no flag changes nothing', () => {
    expect(runCli([WARN, '--summary', '--min-severity', 'warn']).stdout.trimEnd()).toBe(
      `warn 1 risk: ${BURN_TO_ZERO_ADDRESS_RISK}`
    );
    expect(runCli([WARN, '--summary', '--min-severity', 'info']).stdout).toBe(runCli([WARN, '--summary']).stdout);
  });

  it('shows the trimmed report in --summary and accepts --min-severity=level', () => {
    const res = runCli([WARN, '--summary', '--min-severity=high']);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('feeds --fail-on the trimmed report', () => {
    expect(runCli([WARN, '--summary', '--fail-on', 'warn']).status).toBe(2);
    expect(runCli([WARN, '--summary', '--fail-on', 'warn', '--min-severity', 'high']).status).toBe(0);
    expect(runCli([HIGH, '--summary', '--fail-on', 'high', '--min-severity', 'high']).status).toBe(2);
  });

  it('works together with --ignore', () => {
    const res = runCli([HIGH, '--summary', '--min-severity', 'high', '--ignore', UNLIMITED_APPROVAL_RISK]);
    expect(res.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('applies to both sides of --diff', () => {
    const plain = runCli(['--diff', LIMITED, WARN, '--summary']);
    expect(plain.stdout.trimEnd()).toBe(`added 1 risk: ${BURN_TO_ZERO_ADDRESS_RISK}`);
    const trimmed = runCli(['--diff', LIMITED, WARN, '--summary', '--min-severity', 'high']);
    expect(trimmed.stdout.trimEnd()).toBe('added 0 risks');
  });

  it('exits 1 on a missing or unknown level', () => {
    const unknown = runCli([HIGH, '--min-severity', 'severe']);
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toMatch(/Unknown severity "severe"/);
    const missing = runCli([HIGH, '--min-severity']);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(/--min-severity needs a level/);
  });
});
