import { describe, it, expect } from 'vitest';
import { runCli, runCliJson } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';
import { BURN_TO_ZERO_ADDRESS_RISK, UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const LIMITED = approveCalldata(ROUTER, '0a');

describe('CLI e2e: --only', () => {
  it('keeps the named risk in --json and drops the rest', () => {
    const before = runCliJson([HIGH]);
    expect(before.risks).toContain(UNLIMITED_APPROVAL_RISK);
    const kept = runCliJson([HIGH, '--only', UNLIMITED_APPROVAL_RISK]);
    expect(kept.risks).toEqual([UNLIMITED_APPROVAL_RISK]);
    expect(kept.severity).toBe('high');
    expect(kept.payload).toEqual(before.payload);
  });

  it('clears the report when the named id is not present', () => {
    const after = runCliJson([HIGH, '--only', BURN_TO_ZERO_ADDRESS_RISK]);
    expect(after.risks).toEqual([]);
    expect(after.riskDetails).toEqual([]);
    expect(after.severity).toBe('info');
  });

  it('shows the focused report in --summary and accepts --only=ids', () => {
    const res = runCli([HIGH, '--summary', `--only=${UNLIMITED_APPROVAL_RISK}`]);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe(`high 1 risk: ${UNLIMITED_APPROVAL_RISK}`);
    const empty = runCli([HIGH, '--summary', '--only', BURN_TO_ZERO_ADDRESS_RISK]);
    expect(empty.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('feeds --fail-on the focused report', () => {
    expect(runCli([HIGH, '--summary', '--fail-on', 'high']).status).toBe(2);
    expect(
      runCli([HIGH, '--summary', '--fail-on', 'high', '--only', BURN_TO_ZERO_ADDRESS_RISK]).status
    ).toBe(0);
    expect(
      runCli([HIGH, '--summary', '--fail-on', 'high', '--only', UNLIMITED_APPROVAL_RISK]).status
    ).toBe(2);
  });

  it('runs after --ignore, so a waived id is gone even if --only names it', () => {
    const res = runCli([
      HIGH,
      '--summary',
      '--ignore',
      UNLIMITED_APPROVAL_RISK,
      '--only',
      UNLIMITED_APPROVAL_RISK,
    ]);
    expect(res.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('works together with --min-severity', () => {
    const res = runCli([
      WARN,
      '--summary',
      '--only',
      BURN_TO_ZERO_ADDRESS_RISK,
      '--min-severity',
      'high',
    ]);
    expect(res.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('applies to both sides of --diff', () => {
    const plain = runCli(['--diff', LIMITED, HIGH, '--summary']);
    expect(plain.stdout.trimEnd()).toBe(`added 1 risk: ${UNLIMITED_APPROVAL_RISK}`);
    const focused = runCli([
      '--diff',
      LIMITED,
      HIGH,
      '--summary',
      '--only',
      BURN_TO_ZERO_ADDRESS_RISK,
    ]);
    expect(focused.stdout.trimEnd()).toBe('added 0 risks');
    const kept = runCli([
      '--diff',
      LIMITED,
      HIGH,
      '--summary',
      '--only',
      UNLIMITED_APPROVAL_RISK,
    ]);
    expect(kept.stdout.trimEnd()).toBe(`added 1 risk: ${UNLIMITED_APPROVAL_RISK}`);
  });

  it('exits 1 on a missing or unknown id', () => {
    const unknown = runCli([HIGH, '--only', 'unlimited_aproval']);
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toMatch(/Unknown risk id "unlimited_aproval"/);
    const missing = runCli([HIGH, '--only']);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(/--only needs one or more/);
  });

  it('is listed in --help', () => {
    const res = runCli(['--help']);
    expect(res.stdout).toContain('--only <ids>');
  });
});
