import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata } from './fixtures';
import { UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const LIMITED = approveCalldata(ROUTER, '0a');
const EXAMPLE = join(__dirname, '..', '..', 'examples', 'unlimited-approve.hex');

function tmpNamed(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-input-')), name);
}

describe('CLI e2e: --input-file', () => {
  it('reads hex from a file and matches a positional payload', () => {
    const path = tmpNamed('approve.hex');
    writeFileSync(path, `${HIGH}\n`);
    const fromFile = runCli(['--input-file', path, '--json']);
    const positional = runCli([HIGH, '--json']);
    expect(fromFile.status).toBe(0);
    expect(fromFile.stderr).toBe('');
    expect(JSON.parse(fromFile.stdout)).toEqual(JSON.parse(positional.stdout));
    expect(JSON.parse(fromFile.stdout).risks).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('accepts --input-file=path and the example unlimited-approve.hex', () => {
    const res = runCli([`--input-file=${EXAMPLE}`, '--summary']);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe(`high 1 risk: ${UNLIMITED_APPROVAL_RISK}`);
  });

  it('uses two files as --diff baseline then candidate', () => {
    const dir = mkdtempSync(join(tmpdir(), 'txsim-input-diff-'));
    const baseline = join(dir, 'limited.hex');
    const candidate = join(dir, 'unlimited.hex');
    writeFileSync(baseline, LIMITED);
    writeFileSync(candidate, HIGH);
    const res = runCli([
      '--diff',
      '--input-file',
      baseline,
      '--input-file',
      candidate,
      '--json',
    ]);
    expect(res.status).toBe(0);
    const diff = JSON.parse(res.stdout);
    expect(diff.type).toBe('tx_diff');
    expect(diff.addedRisks).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('still prints --fail-on reports when the gate fails', () => {
    const path = tmpNamed('high.hex');
    writeFileSync(path, HIGH);
    const res = runCli(['--input-file', path, '--summary', '--fail-on', 'high']);
    expect(res.status).toBe(2);
    expect(res.stdout).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('exits 1 on a missing path, missing file, empty file, or junk contents', () => {
    const missingFlag = runCli(['--input-file', '--json']);
    expect(missingFlag.status).toBe(1);
    expect(missingFlag.stderr).toMatch(/--input-file needs a file path/);

    const missingFile = runCli([
      '--input-file',
      join(tmpdir(), 'txsim-no-such-input.hex'),
      '--json',
    ]);
    expect(missingFile.status).toBe(1);
    expect(missingFile.stderr).toMatch(/Cannot read input file/);

    const empty = tmpNamed('empty.hex');
    writeFileSync(empty, '  \n');
    const emptyRes = runCli(['--input-file', empty, '--json']);
    expect(emptyRes.status).toBe(1);
    expect(emptyRes.stderr).toMatch(/the file is empty/);

    const junk = tmpNamed('notes.txt');
    writeFileSync(junk, 'not a payload\n');
    const junkRes = runCli(['--input-file', junk, '--json']);
    expect(junkRes.status).toBe(1);
    expect(junkRes.stderr).toMatch(/not hex calldata/);
  });

  it('does not treat the path as calldata', () => {
    const path = tmpNamed('0xdeadbeef.hex');
    writeFileSync(path, HIGH);
    const res = runCli(['--input-file', path, '--json']);
    expect(res.status).toBe(0);
    expect(JSON.parse(res.stdout).type).toBe('erc20_approve');
  });

  it('is listed in --help', () => {
    expect(runCli(['--help']).stdout).toContain('--input-file <path>');
  });
});
