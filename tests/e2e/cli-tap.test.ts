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
  escapeTapYaml,
} from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');
const UNKNOWN = '0xdeadbeef';

function tmpFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-tap-')), name);
}

describe('CLI e2e: --tap', () => {
  it('prints a failed TAP 13 point for an unlimited approval', () => {
    const res = runCli([HIGH, '--tap']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout.startsWith('TAP version 13\n')).toBe(true);
    expect(res.stdout).toContain(`not ok 1 - ${UNLIMITED_APPROVAL_RISK}`);
    expect(res.stdout).toContain('severity: high');
    expect(res.stdout).toContain(
      `message: "${escapeTapYaml(RISK_REASONS[UNLIMITED_APPROVAL_RISK])}"`
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints a passing no_risks point for a clean report', () => {
    const res = runCli([CLEAN, '--tap']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('ok 1 - no_risks');
    expect(res.stdout).toContain('1..1');
    expect(res.stdout).not.toContain('not ok');
  });

  it('skips an unknown payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--tap']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('ok 1 - unsupported_payload # SKIP');
  });

  it('prefixes each point with payload N in a batch', () => {
    const res = runCli([HIGH, WARN, '--tap']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('1..2');
    expect(res.stdout).toContain(
      `not ok 1 - payload 1: ${UNLIMITED_APPROVAL_RISK}`
    );
    expect(res.stdout).toContain(
      `not ok 2 - payload 2: ${BURN_TO_ZERO_ADDRESS_RISK}`
    );
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--tap', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`not ok 1 - ${UNLIMITED_APPROVAL_RISK}`);

    const same = runCli(['--diff', '--tap', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toContain('ok 1 - no_new_risks');
    expect(same.stdout).not.toContain('not ok');
  });

  it('wins over --json, --teamcity, and --gcc so a TAP flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--teamcity', '--gcc', '--tap']);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith('TAP version 13\n')).toBe(true);
    expect(res.stdout).not.toContain('##teamcity[');
    expect(res.stdout).not.toContain('erc20_approve:1:1:');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('report.tap');
    const res = runCli([
      HIGH,
      '--tap',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`not ok 1 - ${UNLIMITED_APPROVAL_RISK}`);
    expect(written.startsWith('TAP version 13\n')).toBe(true);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--tap', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('TAP version 13');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--tap']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain(
      `not ok 1 - payload 1: ${UNLIMITED_APPROVAL_RISK}`
    );
    expect(res.stdout).toContain('ok 2 - payload 2: no_risks');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--tap');
    expect(help.stdout).toContain('TAP');
  });
});
