import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata } from './fixtures';
import { UNLIMITED_APPROVAL_RISK } from '../../src';

const HIGH = approveCalldata(ROUTER, MAX_UINT);

function tmpFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-quiet-')), name);
}

describe('CLI e2e: --quiet', () => {
  it('prints nothing to stdout and still exits 0', () => {
    const text = runCli([HIGH, '--quiet']);
    expect(text.status).toBe(0);
    expect(text.stdout).toBe('');
    expect(text.stderr).toBe('');

    const json = runCli([HIGH, '--json', '--quiet']);
    expect(json.status).toBe(0);
    expect(json.stdout).toBe('');
    expect(json.stderr).toBe('');

    const summary = runCli([HIGH, '--summary', '--quiet']);
    expect(summary.status).toBe(0);
    expect(summary.stdout).toBe('');
  });

  it('still writes --output and still fails --fail-on', () => {
    const path = tmpFile('report.json');
    const res = runCli([HIGH, '--json', '--quiet', '--fail-on', 'high', '--output', path]);
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    expect(res.stderr).toBe('');
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    expect(saved.risks).toContain(UNLIMITED_APPROVAL_RISK);
    expect(saved.severity).toBe('high');
  });

  it('still writes --output for --summary, HTML, and SARIF', () => {
    const summaryPath = tmpFile('summary.txt');
    const summary = runCli([HIGH, '--summary', '--quiet', '--output', summaryPath]);
    expect(summary.status).toBe(0);
    expect(summary.stdout).toBe('');
    expect(readFileSync(summaryPath, 'utf8').trimEnd()).toBe(
      `high 1 risk: ${UNLIMITED_APPROVAL_RISK}`
    );

    const htmlPath = tmpFile('report.html');
    const html = runCli([HIGH, '--html', '--quiet', '--output', htmlPath]);
    expect(html.status).toBe(0);
    expect(html.stdout).toBe('');
    expect(readFileSync(htmlPath, 'utf8')).toContain('<html');

    const sarifPath = tmpFile('report.sarif');
    const sarif = runCli([HIGH, '--sarif', '--quiet', '--output', sarifPath]);
    expect(sarif.status).toBe(0);
    expect(sarif.stdout).toBe('');
    expect(JSON.parse(readFileSync(sarifPath, 'utf8')).version).toBe('2.1.0');
  });

  it('still prints errors on stderr', () => {
    const res = runCli(['0xzzzz', '--quiet']);
    expect(res.status).toBe(1);
    expect(res.stdout).toBe('');
    expect(res.stderr).toMatch(/not valid hex/);
  });

  it('does not hide --help or --version', () => {
    const help = runCli(['--quiet', '--help']);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain('--quiet');
    expect(help.stdout).toContain('Print nothing to stdout');

    const version = runCli(['--version', '--quiet']);
    expect(version.status).toBe(0);
    expect(version.stdout).toMatch(/^tx-sim-risk /);
  });

  it('keeps --diff and --batch-file silent while --output still records them', () => {
    const limited = approveCalldata(ROUTER, '0a');
    const diffPath = tmpFile('diff.json');
    const diff = runCli(['--diff', '--json', '--quiet', '--output', diffPath, limited, HIGH]);
    expect(diff.status).toBe(0);
    expect(diff.stdout).toBe('');
    const parsed = JSON.parse(readFileSync(diffPath, 'utf8'));
    expect(parsed.addedRisks).toContain(UNLIMITED_APPROVAL_RISK);

    const batchPath = tmpFile('batch.json');
    const batch = runCli(['--json', '--quiet', '--output', batchPath, HIGH, limited]);
    expect(batch.status).toBe(0);
    expect(batch.stdout).toBe('');
    expect(JSON.parse(readFileSync(batchPath, 'utf8'))).toHaveLength(2);
  });

  it('is listed in --help', () => {
    expect(runCli(['--help']).stdout).toContain('--quiet');
  });
});
