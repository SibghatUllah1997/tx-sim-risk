import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './fixtures';
import { BURN_TO_ZERO_ADDRESS_RISK, UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');
const EXAMPLE = join(__dirname, '..', '..', 'examples', 'payload-batch.txt');

function tmpNamed(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-batch-')), name);
}

describe('CLI e2e: --batch-file and multi-payload runs', () => {
  it('prints a JSON array from the example batch file', () => {
    const res = runCli(['--batch-file', EXAMPLE, '--json']);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('');
    const reports = JSON.parse(res.stdout);
    expect(Array.isArray(reports)).toBe(true);
    expect(reports).toHaveLength(2);
    expect(reports[0].type).toBe('erc20_approve');
    expect(reports[0].risks).toContain(UNLIMITED_APPROVAL_RISK);
    expect(reports[1].type).toBe('erc20_transfer');
    expect(reports[1].risks).toContain(BURN_TO_ZERO_ADDRESS_RISK);
  });

  it('numbers --summary lines and reports the worst severity', () => {
    const res = runCli([`--batch-file=${EXAMPLE}`, '--summary']);
    expect(res.status).toBe(0);
    const lines = res.stdout.trimEnd().split('\n');
    expect(lines[0]).toBe(`1 high 1 risk: ${UNLIMITED_APPROVAL_RISK}`);
    expect(lines[1]).toBe(`2 warn 1 risk: ${BURN_TO_ZERO_ADDRESS_RISK}`);
    expect(lines[2]).toBe('batch 2 reports, worst high, 2 risks');
  });

  it('treats several --input-file values without --diff as a batch', () => {
    const dir = mkdtempSync(join(tmpdir(), 'txsim-batch-inputs-'));
    const a = join(dir, 'high.hex');
    const b = join(dir, 'clean.hex');
    writeFileSync(a, HIGH);
    writeFileSync(b, CLEAN);
    const res = runCli(['--input-file', a, '--input-file', b, '--json']);
    expect(res.status).toBe(0);
    const reports = JSON.parse(res.stdout);
    expect(reports).toHaveLength(2);
    expect(reports[0].severity).toBe('high');
    expect(reports[1].severity).toBe('info');
  });

  it('exits 2 when any report meets --fail-on, and 0 when none do', () => {
    const gated = runCli(['--batch-file', EXAMPLE, '--summary', '--fail-on', 'high']);
    expect(gated.status).toBe(2);
    expect(gated.stdout).toContain(UNLIMITED_APPROVAL_RISK);

    const path = tmpNamed('warns.txt');
    writeFileSync(path, `${WARN}\n${CLEAN}\n`);
    const clean = runCli(['--batch-file', path, '--summary', '--fail-on', 'high']);
    expect(clean.status).toBe(0);
    expect(clean.stdout).toContain(`1 warn 1 risk: ${BURN_TO_ZERO_ADDRESS_RISK}`);
  });

  it('uses a two-line batch file as --diff baseline then candidate', () => {
    const path = tmpNamed('pair.txt');
    writeFileSync(path, `${CLEAN}\n${HIGH}\n`);
    const res = runCli(['--diff', '--batch-file', path, '--json']);
    expect(res.status).toBe(0);
    const diff = JSON.parse(res.stdout);
    expect(diff.type).toBe('tx_diff');
    expect(diff.addedRisks).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('writes HTML and SARIF for a batch', () => {
    const html = runCli(['--batch-file', EXAMPLE, '--html']);
    expect(html.status).toBe(0);
    expect(html.stdout.startsWith('<!doctype html>')).toBe(true);
    expect(html.stdout).toContain('1. erc20_approve');
    expect(html.stdout).toContain('2. erc20_transfer');
    expect(html.stdout).not.toContain('<script');

    const sarif = runCli(['--batch-file', EXAMPLE, '--sarif']);
    expect(sarif.status).toBe(0);
    const log = JSON.parse(sarif.stdout);
    expect(log.version).toBe('2.1.0');
    const uris = log.runs[0].results.map(
      (r: { locations: Array<{ physicalLocation: { artifactLocation: { uri: string } } }> }) =>
        r.locations[0].physicalLocation.artifactLocation.uri
    );
    expect(uris).toContain('transaction#1');
    expect(uris).toContain('transaction#2');
  });

  it('writes the batch output with --output', () => {
    const out = tmpNamed('batch.json');
    const res = runCli(['--batch-file', EXAMPLE, '--json', '--output', out]);
    expect(res.status).toBe(0);
    expect(readFileSync(out, 'utf8')).toBe(res.stdout);
  });

  it('rejects --fees on a batch, a missing file, and a junk line', () => {
    const fees = runCli(['--batch-file', EXAMPLE, '--fees']);
    expect(fees.status).toBe(1);
    expect(fees.stderr).toMatch(/--fees needs a single payload/);

    const missing = runCli(['--batch-file', join(tmpdir(), 'txsim-no-batch.txt')]);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(/Cannot read batch file/);

    const junk = tmpNamed('junk.txt');
    writeFileSync(junk, `${HIGH}\nnot-a-payload\n`);
    const junkRes = runCli(['--batch-file', junk, '--json']);
    expect(junkRes.status).toBe(1);
    expect(junkRes.stderr).toMatch(/line 2 is not hex calldata/);
  });

  it('keeps a one-line batch file as a single report, not an array', () => {
    const path = tmpNamed('one.txt');
    writeFileSync(path, `${HIGH}\n`);
    const res = runCli(['--batch-file', path, '--json']);
    expect(res.status).toBe(0);
    const report = JSON.parse(res.stdout);
    expect(Array.isArray(report)).toBe(false);
    expect(report.type).toBe('erc20_approve');
  });

  it('is listed in --help', () => {
    expect(runCli(['--help']).stdout).toContain('--batch-file <path>');
  });
});
