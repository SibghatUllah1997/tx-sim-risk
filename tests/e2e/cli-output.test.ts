import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli, runCliJson } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata } from './fixtures';
import { UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);

function tmpFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-output-')), name);
}

describe('CLI e2e: --output', () => {
  it('writes the same JSON as stdout to the file', () => {
    const path = tmpFile('report.json');
    const res = runCli([HIGH, '--json', '--output', path]);
    expect(res.status).toBe(0);
    expect(readFileSync(path, 'utf8')).toBe(res.stdout);
    expect(JSON.parse(res.stdout).risks).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('accepts --output=path and writes --summary', () => {
    const path = tmpFile('summary.txt');
    const res = runCli([HIGH, '--summary', `--output=${path}`]);
    expect(res.status).toBe(0);
    expect(res.stdout.trimEnd()).toBe(`high 1 risk: ${UNLIMITED_APPROVAL_RISK}`);
    expect(readFileSync(path, 'utf8')).toBe(res.stdout);
  });

  it('writes HTML and SARIF the same way', () => {
    const htmlPath = tmpFile('report.html');
    const html = runCli([HIGH, '--html', '--output', htmlPath]);
    expect(html.status).toBe(0);
    expect(html.stdout).toContain('<html');
    expect(readFileSync(htmlPath, 'utf8')).toBe(html.stdout);

    const sarifPath = tmpFile('report.sarif');
    const sarif = runCli([HIGH, '--sarif', '--output', sarifPath]);
    expect(sarif.status).toBe(0);
    expect(JSON.parse(sarif.stdout).version).toBe('2.1.0');
    expect(readFileSync(sarifPath, 'utf8')).toBe(sarif.stdout);
  });

  it('still prints --fail-on reports and keeps the file when the gate fails', () => {
    const path = tmpFile('gated.json');
    const res = runCli([HIGH, '--json', '--fail-on', 'high', '--output', path]);
    expect(res.status).toBe(2);
    expect(readFileSync(path, 'utf8')).toBe(res.stdout);
    expect(JSON.parse(res.stdout).severity).toBe('high');
  });

  it('writes --explain and --list-risks output', () => {
    const explainPath = tmpFile('explain.txt');
    const explain = runCli(['--explain', UNLIMITED_APPROVAL_RISK, '--output', explainPath]);
    expect(explain.status).toBe(0);
    expect(readFileSync(explainPath, 'utf8')).toBe(explain.stdout);
    expect(explain.stdout.startsWith(UNLIMITED_APPROVAL_RISK)).toBe(true);

    const listPath = tmpFile('risks.json');
    const list = runCliJson(['--list-risks', '--output', listPath]);
    expect(list[0].id).toBeDefined();
    expect(JSON.parse(readFileSync(listPath, 'utf8'))).toEqual(list);
  });

  it('exits 1 on a missing path or an unwritable file', () => {
    const missing = runCli([HIGH, '--summary', '--output']);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(/--output needs a file path/);

    const dir = mkdtempSync(join(tmpdir(), 'txsim-output-dir-'));
    const unwritable = runCli([HIGH, '--summary', '--output', dir]);
    expect(unwritable.status).toBe(1);
    expect(unwritable.stderr).toMatch(/Cannot write output file/);
  });

  it('does not treat the path as calldata', () => {
    const path = tmpFile('0xdeadbeef.json');
    writeFileSync(path, '');
    const res = runCli(['--output', path, '--json', HIGH]);
    expect(res.status).toBe(0);
    expect(JSON.parse(readFileSync(path, 'utf8')).type).toBe('erc20_approve');
  });

  it('is listed in --help', () => {
    expect(runCli(['--help']).stdout).toContain('--output <path>');
  });
});
