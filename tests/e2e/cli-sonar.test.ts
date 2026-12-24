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
  return join(mkdtempSync(join(tmpdir(), 'txsim-sonar-')), name);
}

describe('CLI e2e: --sonar', () => {
  it('prints a CRITICAL vulnerability for an unlimited approval', () => {
    const res = runCli([HIGH, '--sonar']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const parsed = JSON.parse(res.stdout) as {
      issues: Array<{
        engineId: string;
        ruleId: string;
        severity: string;
        type: string;
        primaryLocation: { message: string; filePath: string };
      }>;
    };
    expect(parsed.issues).toHaveLength(1);
    expect(parsed.issues[0]!.engineId).toBe('tx-sim-risk');
    expect(parsed.issues[0]!.ruleId).toBe(UNLIMITED_APPROVAL_RISK);
    expect(parsed.issues[0]!.severity).toBe('CRITICAL');
    expect(parsed.issues[0]!.type).toBe('VULNERABILITY');
    expect(parsed.issues[0]!.primaryLocation.message).toContain(
      RISK_REASONS[UNLIMITED_APPROVAL_RISK]
    );
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('prints an empty issues list for a clean report', () => {
    const res = runCli([CLEAN, '--sonar']);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('{\n  "issues": []\n}\n');
  });

  it('emits an INFO unsupported_payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--sonar']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"ruleId": "unsupported_payload"');
    expect(res.stdout).toContain('"severity": "INFO"');
  });

  it('uses a payload-N filePath in a batch', () => {
    const res = runCli([HIGH, WARN, '--sonar']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"filePath": "payload 1"');
    expect(res.stdout).toContain('"filePath": "payload 2"');
    expect(res.stdout).toContain(`"ruleId": "${BURN_TO_ZERO_ADDRESS_RISK}"`);
  });

  it('fails only on risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--sonar', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(added.stdout).toContain(`"ruleId": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(added.stdout).toContain('"filePath": "diff"');

    const same = runCli(['--diff', '--sonar', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stdout).toBe('{\n  "issues": []\n}\n');
  });

  it('wins over --json, --rdjson, and --azure so a Sonar flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--rdjson', '--azure', '--sonar']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"issues"');
    expect(res.stdout).toContain('"engineId": "tx-sim-risk"');
    expect(res.stdout).not.toContain('"diagnostics"');
    expect(res.stdout).not.toContain('##vso[task.logissue');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('sonar.json');
    const res = runCli([
      HIGH,
      '--sonar',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`"ruleId": "${UNLIMITED_APPROVAL_RISK}"`);
    expect(written).toContain('"severity": "CRITICAL"');
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--sonar', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"issues"');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--sonar']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"filePath": "payload 1"');
    expect(res.stdout).not.toContain('"filePath": "payload 2"');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--sonar');
    expect(help.stdout).toContain('SonarQube');
  });
});
