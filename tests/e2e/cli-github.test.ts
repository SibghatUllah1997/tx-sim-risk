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
  return join(mkdtempSync(join(tmpdir(), 'txsim-github-')), name);
}

function annotationLines(stderr: string): string[] {
  return stderr.trimEnd() === '' ? [] : stderr.trimEnd().split('\n');
}

describe('CLI e2e: --github', () => {
  it('prints an error annotation on stderr and leaves stdout as the report', () => {
    const res = runCli([HIGH, '--github', '--summary']);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe(`high 1 risk: ${UNLIMITED_APPROVAL_RISK}`);
    const lines = annotationLines(res.stderr);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe(
      `::error title=${UNLIMITED_APPROVAL_RISK}::${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
  });

  it('maps a warn finding to ::warning', () => {
    const res = runCli([WARN, '--github', '--json']);
    expect(res.status).toBe(0);
    expect(JSON.parse(res.stdout).risks).toContain(BURN_TO_ZERO_ADDRESS_RISK);
    expect(annotationLines(res.stderr)[0]).toBe(
      `::warning title=${BURN_TO_ZERO_ADDRESS_RISK}::${RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]}`
    );
  });

  it('stays silent on stderr for a clean or unknown payload', () => {
    const clean = runCli([CLEAN, '--github', '--summary']);
    expect(clean.status).toBe(0);
    expect(clean.stderr).toBe('');
    expect(clean.stdout.trimEnd()).toBe('info 0 risks');

    const unknown = runCli([UNKNOWN, '--github', '--json']);
    expect(unknown.status).toBe(0);
    expect(unknown.stderr).toBe('');
  });

  it('names each payload in a batch', () => {
    const res = runCli([HIGH, WARN, '--github', '--summary']);
    expect(res.status).toBe(0);
    const lines = annotationLines(res.stderr);
    expect(lines[0]).toBe(
      `::error title=${UNLIMITED_APPROVAL_RISK}::payload 1: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
    expect(lines[1]).toBe(
      `::warning title=${BURN_TO_ZERO_ADDRESS_RISK}::payload 2: ${RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]}`
    );
  });

  it('annotates only risks the candidate adds with --diff', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const added = runCli(['--diff', '--github', '--summary', limited, HIGH]);
    expect(added.status).toBe(0);
    expect(annotationLines(added.stderr)).toEqual([
      `::error title=${UNLIMITED_APPROVAL_RISK}::${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`,
    ]);

    const same = runCli(['--diff', '--github', '--summary', HIGH, HIGH]);
    expect(same.status).toBe(0);
    expect(same.stderr).toBe('');
  });

  it('keeps stdout empty with --quiet, still annotates, still fails --fail-on', () => {
    const path = tmpFile('report.jsonl');
    const res = runCli([
      HIGH,
      '--github',
      '--quiet',
      '--jsonl',
      '--fail-on',
      'high',
      '--output',
      path,
    ]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    expect(annotationLines(res.stderr)[0]).toContain(`title=${UNLIMITED_APPROVAL_RISK}`);
    expect(JSON.parse(readFileSync(path, 'utf8').trimEnd()).risks).toContain(
      UNLIMITED_APPROVAL_RISK
    );
  });

  it('does not write annotations into --output', () => {
    const path = tmpFile('summary.txt');
    const res = runCli([HIGH, '--github', '--summary', '--output', path]);
    expect(res.status).toBe(0);
    expect(readFileSync(path, 'utf8')).toBe(res.stdout);
    expect(readFileSync(path, 'utf8')).not.toContain('::error');
    expect(res.stderr).toContain('::error');
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${CLEAN}\n`);
    const res = runCli(['--batch-file', path, '--github', '--jsonl']);
    expect(res.status).toBe(0);
    expect(annotationLines(res.stderr)).toHaveLength(1);
    expect(res.stderr).toContain('payload 1:');
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--github');
    expect(help.stdout).toContain('GitHub Actions annotations');
  });
});
