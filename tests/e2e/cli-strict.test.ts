import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata } from './fixtures';
import { UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const UNKNOWN = '0xdeadbeef';

function tmpNamed(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-strict-')), name);
}

describe('CLI e2e: --strict', () => {
  it('still prints a soft unknown report when the flag is not used', () => {
    const text = runCli([UNKNOWN]);
    expect(text.status).toBe(0);
    expect(text.stdout.trim()).toBe(
      'Unsupported or unknown transaction data for current decoders.'
    );
    const json = runCli([UNKNOWN, '--json']);
    expect(json.status).toBe(0);
    expect(JSON.parse(json.stdout)).toEqual({ type: 'unknown', risks: [], payload: {} });
  });

  it('exits 1 on an unknown payload instead of printing a soft report', () => {
    for (const extra of [[], ['--json'], ['--summary'], ['--html'], ['--sarif']]) {
      const res = runCli([UNKNOWN, '--strict', ...extra]);
      expect(res.status).toBe(1);
      expect(res.stdout).toBe('');
      expect(res.stderr).toMatch(/no supported call found/);
    }
  });

  it('leaves a decoded payload unchanged', () => {
    const res = runCli([HIGH, '--strict', '--json']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(JSON.parse(res.stdout).risks).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('still exits 2 when --fail-on is met on a decoded payload', () => {
    const res = runCli([HIGH, '--strict', '--fail-on', 'high', '--summary']);
    expect(res.status).toBe(2);
    expect(res.stdout).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('names the unknown item in a batch', () => {
    const path = tmpNamed('mixed.txt');
    writeFileSync(path, `${HIGH}\n${UNKNOWN}\n${HIGH}\n`);
    const res = runCli(['--batch-file', path, '--strict', '--json']);
    expect(res.status).toBe(1);
    expect(res.stdout).toBe('');
    expect(res.stderr).toMatch(/payload 2 is not a supported call/);
  });

  it('keeps a batch of decoded payloads as a JSON array', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const res = runCli(['--strict', '--json', HIGH, limited]);
    expect(res.status).toBe(0);
    const reports = JSON.parse(res.stdout);
    expect(reports).toHaveLength(2);
    expect(reports[0].risks).toContain(UNLIMITED_APPROVAL_RISK);
    expect(reports[1].type).toBe('erc20_approve');
  });

  it('names an unknown --diff side', () => {
    const baseline = runCli(['--diff', '--strict', UNKNOWN, HIGH]);
    expect(baseline.status).toBe(1);
    expect(baseline.stdout).toBe('');
    expect(baseline.stderr).toMatch(/baseline is not a supported call/);

    const candidate = runCli(['--diff', '--strict', HIGH, UNKNOWN]);
    expect(candidate.status).toBe(1);
    expect(candidate.stdout).toBe('');
    expect(candidate.stderr).toMatch(/candidate is not a supported call/);
  });

  it('still works with --quiet: empty stdout, error on stderr', () => {
    const res = runCli([UNKNOWN, '--strict', '--quiet', '--json']);
    expect(res.status).toBe(1);
    expect(res.stdout).toBe('');
    expect(res.stderr).toMatch(/no supported call found/);
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--strict');
    expect(help.stdout).toContain('Exit 1 when a payload is not a supported call');
  });
});
