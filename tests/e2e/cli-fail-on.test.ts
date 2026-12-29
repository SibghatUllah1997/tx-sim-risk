import { describe, it, expect } from 'vitest';
import { serializeTransaction } from 'viem';
import { runCli } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');

describe('CLI e2e: --fail-on', () => {
  it('keeps exiting 0 when the flag is not used', () => {
    expect(runCli([HIGH]).status).toBe(0);
    expect(runCli([WARN, '--json']).status).toBe(0);
  });

  it('exits 2 for a high finding at every level but still prints the report', () => {
    for (const level of ['info', 'warn', 'high']) {
      const res = runCli([HIGH, '--fail-on', level]);
      expect(res.status).toBe(2);
      expect(res.stdout).toContain('unlimited_approval');
    }
  });

  it('only fails a warn finding when the level is warn or lower', () => {
    expect(runCli([WARN, '--fail-on', 'high']).status).toBe(0);
    expect(runCli([WARN, '--fail-on', 'warn']).status).toBe(2);
  });

  it('applies to JSON, HTML and SARIF output', () => {
    for (const format of ['--json', '--html', '--sarif']) {
      const res = runCli([HIGH, format, '--fail-on=high']);
      expect(res.status).toBe(2);
      expect(res.stdout.length).toBeGreaterThan(0);
    }
    const json = runCli([HIGH, '--json', '--fail-on', 'high']);
    expect(JSON.parse(json.stdout).severity).toBe('high');
  });

  it('exits 0 for a report with no risks unless the level is info', () => {
    expect(runCli([CLEAN, '--fail-on', 'warn']).status).toBe(0);
    expect(runCli([CLEAN, '--fail-on', 'info']).status).toBe(2);
  });

  it('fails on a payload it could not decode', () => {
    expect(runCli(['0xdeadbeef', '--fail-on', 'high']).status).toBe(2);
    expect(runCli(['--diff', CLEAN, '0xdeadbeef', '--fail-on', 'high']).status).toBe(2);
    expect(runCli(['0xdeadbeef']).status).toBe(0);
  });

  it('exits 1 with a clear message for a bad level', () => {
    const res = runCli([HIGH, '--fail-on', 'severe']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('Unknown severity "severe"');
    const bare = runCli([HIGH, '--fail-on']);
    expect(bare.status).toBe(1);
    expect(bare.stderr).toContain('--fail-on needs a level');
  });
});

describe('CLI e2e: --fail-on with a raw tx nobody can decode', () => {
  const tx = serializeTransaction({
    type: 'eip1559',
    chainId: 1,
    to: `0x${ROUTER}`,
    data: '0x12345678',
  });

  it('is never a pass, whatever the level', () => {
    for (const extra of [[], ['--min-severity', 'high'], ['--ignore', 'unchecked_call']]) {
      const res = runCli([tx, '--fail-on', 'high', ...extra]);
      expect(res.status).toBe(2);
    }
    expect(runCli(['--diff', CLEAN, tx, '--fail-on', 'high']).status).toBe(2);
  });
});

describe('CLI e2e: --fail-on with --diff', () => {
  const LIMITED = approveCalldata(ROUTER, '0a');

  it('fails when the candidate adds a risk at or above the level', () => {
    for (const format of [[], ['--json'], ['--html'], ['--sarif']]) {
      const res = runCli(['--diff', LIMITED, HIGH, '--fail-on', 'high', ...format]);
      expect(res.status).toBe(2);
      expect(res.stdout.length).toBeGreaterThan(0);
    }
  });

  it('passes when nothing new is added, even if both payloads are risky', () => {
    expect(runCli(['--diff', HIGH, HIGH, '--fail-on', 'info']).status).toBe(0);
    expect(runCli(['--diff', HIGH, LIMITED, '--fail-on', 'warn']).status).toBe(0);
  });

  it('passes when the added risk is below the level', () => {
    expect(runCli(['--diff', LIMITED, WARN, '--fail-on', 'high']).status).toBe(0);
    expect(runCli(['--diff', LIMITED, WARN, '--fail-on', 'warn']).status).toBe(2);
  });
});
