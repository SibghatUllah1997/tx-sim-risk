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
  escapeXml,
} from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');
const UNKNOWN = '0xdeadbeef';

function tmpFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-junit-')), name);
}

describe('CLI e2e: --junit', () => {
  it('prints a failed testcase for an unlimited approval', () => {
    const res = runCli([HIGH, '--junit']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(
      true
    );
    expect(res.stdout).toContain(`name="${UNLIMITED_APPROVAL_RISK}"`);
    expect(res.stdout).toContain('type="high"');
    expect(res.stdout).toContain(escapeXml(RISK_REASONS[UNLIMITED_APPROVAL_RISK]));
    expect(res.stdout).toContain('failures="1"');
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints a passing no_risks case for a clean report', () => {
    const res = runCli([CLEAN, '--junit']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('name="no_risks"');
    expect(res.stdout).toContain('failures="0"');
    expect(res.stdout).not.toContain('<failure');
  });

  it('skips an unknown payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--junit']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('skipped="1"');
    expect(res.stdout).toContain('name="unsupported_payload"');
  });

  it('emits one testsuite per payload in a batch', () => {
    const res = runCli([HIGH, WARN, '--junit']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('name="tx-sim-risk batch"');
    expect(res.stdout).toContain('<testsuite name="payload 1"');
    expect(res.stdout).toContain('<testsuite name="payload 2"');
    expect(res.stdout).toContain(`name="${BURN_TO_ZERO_ADDRESS_RISK}"`);
    expect(res.stdout).toContain('failures="2"');
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--junit', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain('name="tx-sim-risk diff"');
    expect(added.stdout).toContain(`name="${UNLIMITED_APPROVAL_RISK}"`);
    expect(added.stdout).toContain('failures="1"');

    const same = runCli(['--diff', '--junit', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toContain('name="no_new_risks"');
    expect(same.stdout).toContain('failures="0"');
  });

  it('wins over --json and --markdown so a JUnit flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--markdown', '--junit']);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith('<?xml')).toBe(true);
    expect(res.stdout).not.toContain('| Severity |');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('report.xml');
    const res = runCli([
      HIGH,
      '--junit',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`name="${UNLIMITED_APPROVAL_RISK}"`);
    expect(written.startsWith('<?xml')).toBe(true);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--junit', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('<failure');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--junit']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('name="payload 1"');
    expect(res.stdout).toContain('name="payload 2"');
    expect(res.stdout).toContain('name="no_risks"');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--junit');
    expect(help.stdout).toContain('JUnit XML');
  });
});
