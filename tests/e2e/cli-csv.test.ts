import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';
import {
  BURN_TO_ZERO_ADDRESS_RISK,
  RISK_REASONS,
  UNLIMITED_APPROVAL_RISK,
  escapeCsvField,
} from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');
const UNKNOWN = '0xdeadbeef';

function tmpFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-csv-')), name);
}

describe('CLI e2e: --csv', () => {
  it('prints a findings row for an unlimited approval', () => {
    const res = runCli([HIGH, '--csv']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout.startsWith('severity,id,reason\n')).toBe(true);
    expect(res.stdout).toContain(
      `high,${UNLIMITED_APPROVAL_RISK},${escapeCsvField(RISK_REASONS[UNLIMITED_APPROVAL_RISK])}`
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints only the header for a clean report', () => {
    const res = runCli([CLEAN, '--csv']);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('severity,id,reason\n');
  });

  it('emits one unsupported_payload row instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--csv']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('info,unsupported_payload,');
  });

  it('numbers each payload in a batch', () => {
    const res = runCli([HIGH, WARN, '--csv']);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith('payload,severity,id,reason\n')).toBe(true);
    expect(res.stdout).toContain(`1,high,${UNLIMITED_APPROVAL_RISK},`);
    expect(res.stdout).toContain(`2,warn,${BURN_TO_ZERO_ADDRESS_RISK},`);
  });

  it('prints only risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--csv', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`high,${UNLIMITED_APPROVAL_RISK},`);

    const same = runCli(['--diff', '--csv', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toBe('severity,id,reason\n');
  });

  it('wins over --json so a spreadsheet flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--csv']);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith('{')).toBe(false);
    expect(res.stdout.startsWith('severity,id,reason\n')).toBe(true);
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('findings.csv');
    const res = runCli([
      HIGH,
      '--csv',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`high,${UNLIMITED_APPROVAL_RISK},`);
    expect(written.startsWith('severity,id,reason\n')).toBe(true);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--csv', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain(`high,${UNLIMITED_APPROVAL_RISK},`);
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--csv']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain(`1,high,${UNLIMITED_APPROVAL_RISK},`);
    expect(res.stdout).not.toContain('\n2,');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--csv');
    expect(help.stdout).toContain('CSV findings table');
  });
});
