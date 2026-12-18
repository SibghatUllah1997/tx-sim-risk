import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';
import {
  BURN_TO_ZERO_ADDRESS_RISK,
  KNOWN_RISK_IDS,
  UNLIMITED_APPROVAL_RISK,
} from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const UNKNOWN = '0xdeadbeef';

function tmpFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-jsonl-')), name);
}

function parseJsonl(text: string): unknown[] {
  const lines = text.trimEnd() === '' ? [] : text.trimEnd().split('\n');
  return lines.map((line) => JSON.parse(line));
}

describe('CLI e2e: --jsonl', () => {
  it('prints a single report as one compact JSON object', () => {
    const res = runCli([HIGH, '--jsonl']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    expect(res.stdout.includes('\n  ')).toBe(false);
    expect(res.stdout.startsWith('[')).toBe(false);
    const rows = parseJsonl(res.stdout);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: 'erc20_approve',
      risks: expect.arrayContaining([UNLIMITED_APPROVAL_RISK]),
      severity: 'high',
    });
  });

  it('prints a batch as one object per line, not a wrapping array', () => {
    const res = runCli([HIGH, WARN, '--jsonl']);
    expect(res.status).toBe(0);
    const rows = parseJsonl(res.stdout);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      type: 'erc20_approve',
      severity: 'high',
    });
    expect(rows[1]).toMatchObject({
      type: 'erc20_transfer',
      risks: [BURN_TO_ZERO_ADDRESS_RISK],
    });
    expect(JSON.parse(res.stdout.split('\n')[0]!)).toEqual(rows[0]);
  });

  it('keeps an unknown payload as a compact unknown object', () => {
    const res = runCli([UNKNOWN, '--jsonl']);
    expect(res.status).toBe(0);
    expect(parseJsonl(res.stdout)).toEqual([
      { type: 'unknown', risks: [], payload: {} },
    ]);
  });

  it('names an unknown item in a mixed batch as its own line', () => {
    const res = runCli([HIGH, UNKNOWN, '--jsonl']);
    expect(res.status).toBe(0);
    const rows = parseJsonl(res.stdout);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual({ type: 'unknown', risks: [], payload: {} });
  });

  it('still exits 2 when --fail-on is met', () => {
    const res = runCli([HIGH, WARN, '--jsonl', '--fail-on', 'high']);
    expect(res.status).toBe(2);
    expect(parseJsonl(res.stdout)).toHaveLength(2);
  });

  it('still writes --output and stays silent with --quiet', () => {
    const path = tmpFile('reports.jsonl');
    const res = runCli([HIGH, WARN, '--jsonl', '--quiet', '--output', path]);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
    expect(readFileSync(path, 'utf8')).toBe(
      runCli([HIGH, WARN, '--jsonl']).stdout
    );
    expect(parseJsonl(readFileSync(path, 'utf8'))).toHaveLength(2);
  });

  it('prints --diff as one compact object', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const res = runCli(['--diff', '--jsonl', limited, HIGH]);
    expect(res.status).toBe(0);
    const rows = parseJsonl(res.stdout);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: 'tx_diff',
      addedRisks: expect.arrayContaining([UNLIMITED_APPROVAL_RISK]),
    });
  });

  it('prints --list-risks as one object per id', () => {
    const res = runCli(['--list-risks', '--jsonl']);
    expect(res.status).toBe(0);
    const rows = parseJsonl(res.stdout);
    expect(rows).toHaveLength(KNOWN_RISK_IDS.length);
    expect(rows[0]).toEqual({
      id: expect.any(String),
      reason: expect.any(String),
      severity: 'high',
    });
    expect(rows.map((row) => (row as { id: string }).id).sort()).toEqual(
      [...KNOWN_RISK_IDS].sort()
    );
  });

  it('prints --explain as one compact object', () => {
    const res = runCli(['--explain', UNLIMITED_APPROVAL_RISK, '--jsonl']);
    expect(res.status).toBe(0);
    const rows = parseJsonl(res.stdout);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: UNLIMITED_APPROVAL_RISK,
      severity: 'high',
    });
  });

  it('still works with --batch-file', () => {
    const path = tmpFile('batch.txt');
    writeFileSync(path, `${HIGH}\n${WARN}\n`);
    const res = runCli(['--batch-file', path, '--jsonl']);
    expect(res.status).toBe(0);
    expect(parseJsonl(res.stdout)).toHaveLength(2);
  });

  it('is listed in --help', () => {
    const help = runCli(['--help']);
    expect(help.stdout).toContain('--jsonl');
    expect(help.stdout).toContain('one object per line');
  });
});
