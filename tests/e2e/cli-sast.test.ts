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
  return join(mkdtempSync(join(tmpdir(), 'txsim-sast-')), name);
}

describe('CLI e2e: --sast', () => {
  it('prints a Critical vulnerability for an unlimited approval', () => {
    const res = runCli([HIGH, '--sast']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const parsed = JSON.parse(res.stdout) as {
      version: string;
      scan: { type: string; status: string };
      vulnerabilities: Array<{
        name: string;
        severity: string;
        category: string;
        message: string;
        location: { file: string };
      }>;
    };
    expect(parsed.scan.type).toBe('sast');
    expect(parsed.scan.status).toBe('success');
    expect(parsed.vulnerabilities).toHaveLength(1);
    expect(parsed.vulnerabilities[0]!.name).toBe(UNLIMITED_APPROVAL_RISK);
    expect(parsed.vulnerabilities[0]!.severity).toBe('Critical');
    expect(parsed.vulnerabilities[0]!.category).toBe('sast');
    expect(parsed.vulnerabilities[0]!.message).toContain(
      RISK_REASONS[UNLIMITED_APPROVAL_RISK]
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints an empty vulnerabilities list for a clean report', () => {
    const res = runCli([CLEAN, '--sast']);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout) as { vulnerabilities: unknown[] };
    expect(parsed.vulnerabilities).toEqual([]);
  });

  it('emits an Info unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--sast']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"name": "unsupported_payload"');
    expect(res.stdout).toContain('"severity": "Info"');
  });

  it('uses a payload-N file in a batch', () => {
    const res = runCli([HIGH, WARN, '--sast']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"file": "payload 1"');
    expect(res.stdout).toContain('"file": "payload 2"');
    expect(res.stdout).toContain(`"name": "${BURN_TO_ZERO_ADDRESS_RISK}"`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--sast', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`"name": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(added.stdout).toContain('"file": "diff"');

    const same = runCli(['--diff', '--sast', HIGH, HIGH]);
    expect(same.status).toBe(0);
    const parsed = JSON.parse(same.stdout) as { vulnerabilities: unknown[] };
    expect(parsed.vulnerabilities).toEqual([]);
  });

  it('wins over --json, --msbuild, and --sonar so a SAST flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--msbuild', '--sonar', '--sast']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"vulnerabilities"');
    expect(res.stdout).toContain('"type": "sast"');
    expect(res.stdout).not.toContain('(1,1): error ');
    expect(res.stdout).not.toContain('"engineId"');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('sast.json');
    const res = runCli([
      HIGH,
      '--sast',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`"name": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(written).toContain('"severity": "Critical"');
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--sast', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"vulnerabilities"');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--sast']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"file": "payload 1"');
    expect(res.stdout).not.toContain('"file": "payload 2"');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--sast');
    expect(help.stdout).toContain('SAST');
  });
});
