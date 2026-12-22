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
  escapeTeamcity,
} from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');
const UNKNOWN = '0xdeadbeef';

function tmpFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-teamcity-')), name);
}

describe('CLI e2e: --teamcity', () => {
  it('prints an ERROR inspection for an unlimited approval', () => {
    const res = runCli([HIGH, '--teamcity']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout.startsWith('##teamcity[inspectionType ')).toBe(true);
    expect(res.stdout).toContain(`typeId='${UNLIMITED_APPROVAL_RISK}'`);
    expect(res.stdout).toContain("SEVERITY='ERROR'");
    expect(res.stdout).toContain(
      escapeTeamcity(RISK_REASONS[UNLIMITED_APPROVAL_RISK])
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints nothing for a clean report', () => {
    const res = runCli([CLEAN, '--teamcity']);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
  });

  it('emits an INFO unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--teamcity']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("typeId='unsupported_payload'");
    expect(res.stdout).toContain("SEVERITY='INFO'");
  });

  it('uses a payload-N file field in a batch', () => {
    const res = runCli([HIGH, WARN, '--teamcity']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("file='payload 1'");
    expect(res.stdout).toContain("file='payload 2'");
    expect(res.stdout).toContain(`typeId='${BURN_TO_ZERO_ADDRESS_RISK}'`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--teamcity', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`typeId='${UNLIMITED_APPROVAL_RISK}'`);
    expect(added.stdout).toContain("file='diff'");

    const same = runCli(['--diff', '--teamcity', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toBe('');
  });

  it('wins over --json, --code-quality, and --gcc so a TeamCity flag is not swallowed', () => {
    const res = runCli([
      HIGH,
      '--json',
      '--code-quality',
      '--gcc',
      '--teamcity',
    ]);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith('##teamcity[')).toBe(true);
    expect(res.stdout).not.toContain('"check_name"');
    expect(res.stdout).not.toContain('erc20_approve:1:1:');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('teamcity.txt');
    const res = runCli([
      HIGH,
      '--teamcity',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`typeId='${UNLIMITED_APPROVAL_RISK}'`);
    expect(written.startsWith('##teamcity[inspectionType ')).toBe(true);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--teamcity', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('##teamcity[');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--teamcity']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("file='payload 1'");
    expect(res.stdout).not.toContain("file='payload 2'");
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--teamcity');
    expect(help.stdout).toContain('TeamCity');
  });
});
