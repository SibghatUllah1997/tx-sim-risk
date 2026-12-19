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
  return join(mkdtempSync(join(tmpdir(), 'txsim-markdown-')), name);
}

describe('CLI e2e: --markdown', () => {
  it('prints a findings table for an unlimited approval', () => {
    const res = runCli([HIGH, '--markdown']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout).toContain('# tx-sim-risk');
    expect(res.stdout).toContain('- Type: `erc20_approve`');
    expect(res.stdout).toContain('- Severity: **high**');
    expect(res.stdout).toContain(`\`${UNLIMITED_APPROVAL_RISK}\``);
    expect(res.stdout).toContain(RISK_REASONS[UNLIMITED_APPROVAL_RISK]);
    expect(res.stdout.endsWith('\n')).toBe(true);
  });

  it('says no findings on a clean report', () => {
    const res = runCli([CLEAN, '--markdown']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('- Risks: 0');
    expect(res.stdout).toContain('No findings.');
  });

  it('renders an unknown payload instead of exiting 1', () => {
    const res = runCli([UNKNOWN, '--markdown']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('- Type: `unknown`');
    expect(res.stdout).toContain('Unsupported or unknown transaction data');
  });

  it('numbers each payload in a batch and rolls up the worst severity', () => {
    const res = runCli([HIGH, WARN, '--markdown']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('# tx-sim-risk batch');
    expect(res.stdout).toContain('- Reports: 2 reports');
    expect(res.stdout).toContain('- Worst: **high**');
    expect(res.stdout).toContain('## 1. erc20_approve');
    expect(res.stdout).toContain('## 2. erc20_transfer');
    expect(res.stdout).toContain(`\`${BURN_TO_ZERO_ADDRESS_RISK}\``);
  });

  it('prints a diff table of risks the candidate adds', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const res = runCli(['--diff', '--markdown', limited, HIGH]);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('# tx-sim-risk diff');
    expect(res.stdout).toContain('- Added risks: 1');
    expect(res.stdout).toContain(`\`${UNLIMITED_APPROVAL_RISK}\``);
    expect(res.stdout).toContain('| Field | Before | After |');
  });

  it('wins over --json so a job summary flag is not swallowed', () => {
    const res = runCli([HIGH, '--json', '--markdown']);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith('{')).toBe(false);
    expect(res.stdout).toContain('| Severity | Id | Reason |');
  });

  it('keeps stdout empty with --quiet, still writes --output, still fails --fail-on', () => {
    const path = tmpFile('summary.md');
    const res = runCli([
      HIGH,
      '--markdown',
      '--quiet',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const written = readFileSync(path, 'utf8');
    expect(written).toContain(`\`${UNLIMITED_APPROVAL_RISK}\``);
    expect(written.startsWith('# tx-sim-risk')).toBe(true);
  });

  it('still annotates on stderr with --github', () => {
    const res = runCli([HIGH, '--markdown', '--github']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('| Severity | Id | Reason |');
    expect(res.stderr).toContain(`::error title=${UNLIMITED_APPROVAL_RISK}::`);
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--markdown']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('## 1. erc20_approve');
    expect(res.stdout).toContain('## 2. erc20_approve');
    expect(res.stdout).toContain('No findings.');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--markdown');
    expect(help.stdout).toContain('Markdown findings table');
  });
});
