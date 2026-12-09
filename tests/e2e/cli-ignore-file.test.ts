import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli, runCliJson } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';
import { BURN_TO_ZERO_ADDRESS_RISK, UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const LIMITED = approveCalldata(ROUTER, '0a');

let dir: string;
let waiveApproval: string;
let waiveBoth: string;
let onlyComments: string;
let typo: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'txsim-ignore-file-'));
  waiveApproval = join(dir, 'approval.txt');
  waiveBoth = join(dir, 'both.txt');
  onlyComments = join(dir, 'comments.txt');
  typo = join(dir, 'typo.txt');
  writeFileSync(waiveApproval, `# router we deploy ourselves\n${UNLIMITED_APPROVAL_RISK}\n`);
  writeFileSync(waiveBoth, `${UNLIMITED_APPROVAL_RISK} # ok for the router\n\n${BURN_TO_ZERO_ADDRESS_RISK}\n`);
  writeFileSync(onlyComments, '# nothing waived yet\n');
  writeFileSync(typo, `${UNLIMITED_APPROVAL_RISK}\nunlimited_aproval\n`);
});

describe('CLI e2e: --ignore-file', () => {
  it('drops the listed risk from --json and lowers the severity', () => {
    const before = runCliJson([HIGH]);
    expect(before.risks).toContain(UNLIMITED_APPROVAL_RISK);
    const after = runCliJson([HIGH, '--ignore-file', waiveApproval]);
    expect(after.risks).not.toContain(UNLIMITED_APPROVAL_RISK);
    expect(after.severity).not.toBe('high');
    expect(after.payload).toEqual(before.payload);
  });

  it('accepts the --ignore-file=path form', () => {
    const res = runCli([HIGH, '--summary', `--ignore-file=${waiveApproval}`]);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('lets a waived finding pass --fail-on', () => {
    const waived = runCli([HIGH, '--summary', '--fail-on', 'high', '--ignore-file', waiveApproval]);
    expect(waived.status).toBe(0);
  });

  it('waives every id in the file, and adds to --ignore', () => {
    const both = runCli([WARN, '--summary', '--ignore-file', waiveBoth]);
    expect(both.stdout.trimEnd()).toBe('info 0 risks');
    const mixed = runCli([WARN, '--summary', '--ignore', UNLIMITED_APPROVAL_RISK, '--ignore-file', waiveBoth]);
    expect(mixed.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('applies to both sides of --diff', () => {
    const waived = runCli(['--diff', LIMITED, HIGH, '--summary', '--ignore-file', waiveApproval]);
    expect(waived.stdout.trimEnd()).toBe('added 0 risks');
  });

  it('does not treat the file path as a payload', () => {
    const res = runCli(['--ignore-file', waiveApproval, HIGH, '--summary']);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe('info 0 risks');
  });

  it('exits 1 when the file is missing, empty of ids, or has a typo', () => {
    const missing = runCli([HIGH, '--ignore-file', join(dir, 'nope.txt')]);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(/Cannot read ignore file/);
    const empty = runCli([HIGH, '--ignore-file', onlyComments]);
    expect(empty.status).toBe(1);
    expect(empty.stderr).toMatch(/no risk ids/);
    const bad = runCli([HIGH, '--ignore-file', typo]);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toMatch(/Unknown risk id "unlimited_aproval" on line 2/);
  });
});
