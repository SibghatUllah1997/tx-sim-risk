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
  return join(mkdtempSync(join(tmpdir(), 'txsim-bitbucket-')), name);
}

describe('CLI e2e: --bitbucket', () => {
  it('prints a HIGH annotation for an unlimited approval', () => {
    const res = runCli([HIGH, '--bitbucket']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const parsed = JSON.parse(res.stdout) as {
      title: string;
      result: string;
      report_type: string;
      annotations: Array<{
        title: string;
        severity: string;
        annotation_type: string;
        summary: string;
        path: string;
      }>;
    };
    expect(parsed.title).toBe('tx-sim-risk');
    expect(parsed.report_type).toBe('SECURITY');
    expect(parsed.result).toBe('FAILED');
    expect(parsed.annotations).toHaveLength(1);
    expect(parsed.annotations[0]!.title).toBe(UNLIMITED_APPROVAL_RISK);
    expect(parsed.annotations[0]!.severity).toBe('HIGH');
    expect(parsed.annotations[0]!.annotation_type).toBe('VULNERABILITY');
    expect(parsed.annotations[0]!.summary).toContain(
      RISK_REASONS[UNLIMITED_APPROVAL_RISK]
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints PASSED with empty annotations for a clean report', () => {
    const res = runCli([CLEAN, '--bitbucket']);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout) as {
      result: string;
      annotations: unknown[];
    };
    expect(parsed.result).toBe('PASSED');
    expect(parsed.annotations).toEqual([]);
  });

  it('emits a LOW unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--bitbucket']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"title": "unsupported_payload"');
    expect(res.stdout).toContain('"severity": "LOW"');
  });

  it('uses a payload-N path in a batch', () => {
    const res = runCli([HIGH, WARN, '--bitbucket']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"path": "payload 1"');
    expect(res.stdout).toContain('"path": "payload 2"');
    expect(res.stdout).toContain(`"title": "${BURN_TO_ZERO_ADDRESS_RISK}"`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--bitbucket', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`"title": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(added.stdout).toContain('"path": "diff"');

    const same = runCli(['--diff', '--bitbucket', HIGH, HIGH]);
    expect(same.status).toBe(0);
    const parsed = JSON.parse(same.stdout) as {
      result: string;
      annotations: unknown[];
    };
    expect(parsed.result).toBe('PASSED');
    expect(parsed.annotations).toEqual([]);
  });

  it('wins over --json, --sast, and --msbuild so a Bitbucket flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--sast', '--msbuild', '--bitbucket']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"annotations"');
    expect(res.stdout).toContain('"report_type": "SECURITY"');
    expect(res.stdout).not.toContain('"vulnerabilities"');
    expect(res.stdout).not.toContain('(1,1): error ');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('bitbucket.json');
    const res = runCli([
      HIGH,
      '--bitbucket',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`"title": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(written).toContain('"severity": "HIGH"');
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--bitbucket', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"annotations"');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--bitbucket']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"path": "payload 1"');
    expect(res.stdout).not.toContain('"path": "payload 2"');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--bitbucket');
    expect(help.stdout).toContain('Bitbucket');
  });
});
