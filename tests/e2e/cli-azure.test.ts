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
  return join(mkdtempSync(join(tmpdir(), 'txsim-azure-')), name);
}

describe('CLI e2e: --azure', () => {
  it('prints an error logissue for an unlimited approval', () => {
    const res = runCli([HIGH, '--azure']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout.startsWith('##vso[task.logissue type=error;')).toBe(true);
    expect(res.stdout).toContain(`code=${UNLIMITED_APPROVAL_RISK}]`);
    expect(res.stdout).toContain(RISK_REASONS[UNLIMITED_APPROVAL_RISK]);
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints nothing for a clean report', () => {
    const res = runCli([CLEAN, '--azure']);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
  });

  it('emits a warning unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--azure']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('code=unsupported_payload]');
    expect(res.stdout).toContain('type=warning;');
  });

  it('uses a payload-N sourcepath in a batch', () => {
    const res = runCli([HIGH, WARN, '--azure']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('sourcepath=payload 1;');
    expect(res.stdout).toContain('sourcepath=payload 2;');
    expect(res.stdout).toContain(`code=${BURN_TO_ZERO_ADDRESS_RISK}]`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--azure', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`code=${UNLIMITED_APPROVAL_RISK}]`);
    expect(added.stdout).toContain('sourcepath=diff;');

    const same = runCli(['--diff', '--azure', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toBe('');
  });

  it('wins over --json, --tap, and --teamcity so an Azure flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--tap', '--teamcity', '--azure']);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith('##vso[task.logissue ')).toBe(true);
    expect(res.stdout).not.toContain('TAP version 13');
    expect(res.stdout).not.toContain('##teamcity[');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('azure.txt');
    const res = runCli([
      HIGH,
      '--azure',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`code=${UNLIMITED_APPROVAL_RISK}]`);
    expect(written.startsWith('##vso[task.logissue type=error;')).toBe(true);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--azure', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('##vso[task.logissue');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--azure']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('sourcepath=payload 1;');
    expect(res.stdout).not.toContain('sourcepath=payload 2;');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--azure');
    expect(help.stdout).toContain('Azure');
  });
});
