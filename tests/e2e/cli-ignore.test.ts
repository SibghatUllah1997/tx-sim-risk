import { describe, it, expect } from 'vitest';
import { runCli, runCliJson } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';
import { BURN_TO_ZERO_ADDRESS_RISK, UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const LIMITED = approveCalldata(ROUTER, '0a');

describe('CLI e2e: --ignore', () => {
  it('drops the waived risk from --json and lowers the severity', () => {
    const before = runCliJson([HIGH]);
    expect(before.risks).toContain(UNLIMITED_APPROVAL_RISK);
    const after = runCliJson([HIGH, '--ignore', UNLIMITED_APPROVAL_RISK]);
    expect(after.risks).not.toContain(UNLIMITED_APPROVAL_RISK);
    expect(after.severity).not.toBe('high');
    expect(after.payload).toEqual(before.payload);
  });

  it('shows the waived report in --summary', () => {
    const res = runCli([HIGH, '--summary', '--ignore', UNLIMITED_APPROVAL_RISK]);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('lets a waived finding pass --fail-on', () => {
    const blocked = runCli([HIGH, '--summary', '--fail-on', 'high']);
    expect(blocked.status).toBe(2);
    const waived = runCli([HIGH, '--summary', '--fail-on', 'high', '--ignore', UNLIMITED_APPROVAL_RISK]);
    expect(waived.status).toBe(0);
  });

  it('only waives the ids it is given', () => {
    const res = runCli([WARN, '--summary', '--ignore', UNLIMITED_APPROVAL_RISK]);
    expect(res.stdout.trimEnd()).toBe(`warn 1 risk: ${BURN_TO_ZERO_ADDRESS_RISK}`);
    const both = runCli([WARN, '--summary', '--ignore', `${UNLIMITED_APPROVAL_RISK},${BURN_TO_ZERO_ADDRESS_RISK}`]);
    expect(both.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('applies to both sides of --diff', () => {
    const plain = runCli(['--diff', LIMITED, HIGH, '--summary']);
    expect(plain.stdout.trimEnd()).toBe(`added 1 risk: ${UNLIMITED_APPROVAL_RISK}`);
    const waived = runCli(['--diff', LIMITED, HIGH, '--summary', '--ignore', UNLIMITED_APPROVAL_RISK]);
    expect(waived.stdout.trimEnd()).toBe('added 0 risks');
  });

  it('exits 1 on an unknown id and says which one', () => {
    const res = runCli([HIGH, '--ignore', 'unlimited_aproval']);
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/Unknown risk id "unlimited_aproval"/);
  });
});
