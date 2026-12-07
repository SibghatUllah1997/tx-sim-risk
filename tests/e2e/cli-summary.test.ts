import { describe, it, expect } from 'vitest';
import { runCli } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';
import { UNLIMITED_APPROVAL_RISK, BURN_TO_ZERO_ADDRESS_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');
const LIMITED = approveCalldata(ROUTER, '0a');

describe('CLI e2e: --summary', () => {
  it('prints one line for a high finding and still exits 0 without --fail-on', () => {
    const res = runCli([HIGH, '--summary']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const line = res.stdout.trimEnd();
    expect(line.split('\n')).toHaveLength(1);
    expect(line.startsWith('high ')).toBe(true);
    expect(line).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('prints a singular line for a single warn risk', () => {
    const res = runCli([WARN, '--summary']);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe(`warn 1 risk: ${BURN_TO_ZERO_ADDRESS_RISK}`);
  });

  it('prints info 0 risks for a clean approve', () => {
    const res = runCli([CLEAN, '--summary']);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('still exits 2 when --fail-on is met', () => {
    const res = runCli([HIGH, '--summary', '--fail-on', 'high']);
    expect(res.status).toBe(2);
    expect(res.stdout).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('in --diff mode, lists only risks the candidate adds', () => {
    const added = runCli(['--diff', LIMITED, HIGH, '--summary']);
    expect(added.status).toBe(0);
    expect(added.stdout.trimEnd()).toBe(`added 1 risk: ${UNLIMITED_APPROVAL_RISK}`);

    const none = runCli(['--diff', HIGH, LIMITED, '--summary']);
    expect(none.status).toBe(0);
    expect(none.stdout.trimEnd()).toBe('added 0 risks');
  });

  it('lets --json keep the full report when both flags are set', () => {
    const res = runCli([HIGH, '--json', '--summary']);
    expect(res.status).toBe(0);
    const report = JSON.parse(res.stdout);
    expect(report.risks).toContain(UNLIMITED_APPROVAL_RISK);
  });
});
