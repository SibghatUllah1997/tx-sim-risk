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
  return join(mkdtempSync(join(tmpdir(), 'txsim-code-quality-')), name);
}

describe('CLI e2e: --code-quality', () => {
  it('prints a Code Climate issue for an unlimited approval', () => {
    const res = runCli([HIGH, '--code-quality']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const issues = JSON.parse(res.stdout) as Array<{
      check_name: string;
      severity: string;
      description: string;
    }>;
    expect(issues).toHaveLength(1);
    expect(issues[0]!.check_name).toBe(UNLIMITED_APPROVAL_RISK);
    expect(issues[0]!.severity).toBe('major');
    expect(issues[0]!.description).toContain(
      RISK_REASONS[UNLIMITED_APPROVAL_RISK]
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints an empty array for a clean report', () => {
    const res = runCli([CLEAN, '--code-quality']);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('[]\n');
  });

  it('emits an info-level unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--code-quality']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"check_name": "unsupported_payload"');
    expect(res.stdout).toContain('"severity": "info"');
  });

  it('uses a payload-N path in a batch', () => {
    const res = runCli([HIGH, WARN, '--code-quality']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"path": "payload 1"');
    expect(res.stdout).toContain('"path": "payload 2"');
    expect(res.stdout).toContain(`"check_name": "${BURN_TO_ZERO_ADDRESS_RISK}"`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--code-quality', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`"check_name": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(added.stdout).toContain('"path": "diff"');

    const same = runCli(['--diff', '--code-quality', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toBe('[]\n');
  });

  it('wins over --json, --csv, --junit, and --checkstyle so a Code Quality flag is not swallowed', () => {
    const res = runCli([
      HIGH,
      '--json',
      '--csv',
      '--junit',
      '--checkstyle',
      '--code-quality',
    ]);
    expect(res.status).toBe(0);
    expect(res.stdout.trimStart().startsWith('[')).toBe(true);
    expect(res.stdout).toContain('"check_name"');
    expect(res.stdout).not.toContain('<checkstyle');
    expect(res.stdout).not.toContain('severity,id,reason');
    expect(res.stdout).not.toContain('<testsuites');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('gl-code-quality.json');
    const res = runCli([
      HIGH,
      '--code-quality',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`"check_name": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(JSON.parse(written)).toHaveLength(1);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--code-quality', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain(`"check_name": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--code-quality']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"path": "payload 1"');
    expect(res.stdout).not.toContain('"path": "payload 2"');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--code-quality');
    expect(help.stdout).toContain('Code Quality');
  });
});
