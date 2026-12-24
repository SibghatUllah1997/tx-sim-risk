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
  return join(mkdtempSync(join(tmpdir(), 'txsim-rdjson-')), name);
}

describe('CLI e2e: --rdjson', () => {
  it('prints an ERROR diagnostic for an unlimited approval', () => {
    const res = runCli([HIGH, '--rdjson']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const parsed = JSON.parse(res.stdout) as {
      source: { name: string };
      diagnostics: Array<{
        severity: string;
        code: { value: string };
        message: string;
        location: { path: string };
      }>;
    };
    expect(parsed.source.name).toBe('tx-sim-risk');
    expect(parsed.diagnostics).toHaveLength(1);
    expect(parsed.diagnostics[0]!.severity).toBe('ERROR');
    expect(parsed.diagnostics[0]!.code.value).toBe(UNLIMITED_APPROVAL_RISK);
    expect(parsed.diagnostics[0]!.message).toContain(
      RISK_REASONS[UNLIMITED_APPROVAL_RISK]
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints an empty diagnostics list for a clean report', () => {
    const res = runCli([CLEAN, '--rdjson']);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout) as { diagnostics: unknown[] };
    expect(parsed.diagnostics).toEqual([]);
  });

  it('emits an INFO unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--rdjson']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"value": "unsupported_payload"');
    expect(res.stdout).toContain('"severity": "INFO"');
  });

  it('uses a payload-N path in a batch', () => {
    const res = runCli([HIGH, WARN, '--rdjson']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"path": "payload 1"');
    expect(res.stdout).toContain('"path": "payload 2"');
    expect(res.stdout).toContain(`"value": "${BURN_TO_ZERO_ADDRESS_RISK}"`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--rdjson', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`"value": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(added.stdout).toContain('"path": "diff"');

    const same = runCli(['--diff', '--rdjson', HIGH, HIGH]);
    expect(same.status).toBe(0);
    const parsed = JSON.parse(same.stdout) as { diagnostics: unknown[] };
    expect(parsed.diagnostics).toEqual([]);
  });

  it('wins over --json, --azure, and --tap so an RDJSON flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--azure', '--tap', '--rdjson']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"diagnostics"');
    expect(res.stdout).not.toContain('##vso[task.logissue');
    expect(res.stdout).not.toContain('TAP version 13');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('rdjson.json');
    const res = runCli([
      HIGH,
      '--rdjson',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`"value": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(written).toContain('"severity": "ERROR"');
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--rdjson', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"diagnostics"');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--rdjson']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"path": "payload 1"');
    expect(res.stdout).not.toContain('"path": "payload 2"');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--rdjson');
    expect(help.stdout).toContain('reviewdog');
  });
});
