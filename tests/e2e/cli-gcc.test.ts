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
} from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');
const UNKNOWN = '0xdeadbeef';

function tmpFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-gcc-')), name);
}

describe('CLI e2e: --gcc', () => {
  it('prints an error diagnostic for an unlimited approval', () => {
    const res = runCli([HIGH, '--gcc']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout.startsWith('erc20_approve:1:1: error: ')).toBe(true);
    expect(res.stdout).toContain(
      `${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints nothing for a clean report', () => {
    const res = runCli([CLEAN, '--gcc']);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
  });

  it('emits a note-level unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--gcc']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('unknown:1:1: note: unsupported_payload:');
  });

  it('uses a payload-N file field in a batch', () => {
    const res = runCli([HIGH, WARN, '--gcc']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain(`payload 1:1:1: error: ${UNLIMITED_APPROVAL_RISK}:`);
    expect(res.stdout).toContain(`payload 2:1:1: warning: ${BURN_TO_ZERO_ADDRESS_RISK}:`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--gcc', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`diff:1:1: error: ${UNLIMITED_APPROVAL_RISK}:`);

    const same = runCli(['--diff', '--gcc', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toBe('');
  });

  it('wins over --json, --checkstyle, and --code-quality so a GCC flag is not swallowed', () => {
    const res = runCli([
      HIGH,
      '--json',
      '--checkstyle',
      '--code-quality',
      '--gcc',
    ]);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith('erc20_approve:1:1: error: ')).toBe(true);
    expect(res.stdout).not.toContain('<checkstyle');
    expect(res.stdout).not.toContain('"check_name"');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('findings.gcc');
    const res = runCli([
      HIGH,
      '--gcc',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`error: ${UNLIMITED_APPROVAL_RISK}:`);
    expect(written.startsWith('erc20_approve:1:1: error: ')).toBe(true);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--gcc', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('error: ');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--gcc']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('payload 1:1:1: error: ');
    expect(res.stdout).not.toContain('payload 2:');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--gcc');
    expect(help.stdout).toContain('GCC-style');
  });
});
