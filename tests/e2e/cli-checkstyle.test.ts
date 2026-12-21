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
  return join(mkdtempSync(join(tmpdir(), 'txsim-checkstyle-')), name);
}

describe('CLI e2e: --checkstyle', () => {
  it('prints an error for an unlimited approval', () => {
    const res = runCli([HIGH, '--checkstyle']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(
      true
    );
    expect(res.stdout).toContain('<checkstyle version="4.3">');
    expect(res.stdout).toContain('severity="error"');
    expect(res.stdout).toContain(`source="tx-sim-risk.${UNLIMITED_APPROVAL_RISK}"`);
    expect(res.stdout).toContain(
      escapeXml(`${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`)
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints an empty file for a clean report', () => {
    const res = runCli([CLEAN, '--checkstyle']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('<file name="erc20_approve"/>');
    expect(res.stdout).not.toContain('<error');
  });

  it('emits an info-level unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--checkstyle']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('source="tx-sim-risk.unsupported_payload"');
    expect(res.stdout).toContain('severity="info"');
  });

  it('emits one file per payload in a batch', () => {
    const res = runCli([HIGH, WARN, '--checkstyle']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('<file name="payload 1">');
    expect(res.stdout).toContain('<file name="payload 2">');
    expect(res.stdout).toContain(`source="tx-sim-risk.${BURN_TO_ZERO_ADDRESS_RISK}"`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--checkstyle', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain('<file name="diff">');
    expect(added.stdout).toContain(`source="tx-sim-risk.${UNLIMITED_APPROVAL_RISK}"`);

    const same = runCli(['--diff', '--checkstyle', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toContain('<file name="diff"/>');
    expect(same.stdout).not.toContain('<error');
  });

  it('wins over --json, --csv, and --junit so a Checkstyle flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--csv', '--junit', '--checkstyle']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('<checkstyle version="4.3">');
    expect(res.stdout).not.toContain('severity,id,reason');
    expect(res.stdout).not.toContain('<testsuites');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('checkstyle.xml');
    const res = runCli([
      HIGH,
      '--checkstyle',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`source="tx-sim-risk.${UNLIMITED_APPROVAL_RISK}"`);
    expect(written.startsWith('<?xml')).toBe(true);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--checkstyle', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('<error');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--checkstyle']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('<file name="payload 1">');
    expect(res.stdout).toContain('<file name="payload 2"/>');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--checkstyle');
    expect(help.stdout).toContain('Checkstyle XML');
  });
});
