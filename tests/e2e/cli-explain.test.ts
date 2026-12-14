import { describe, it, expect } from 'vitest';
import { runCli } from './runCli';
import { KNOWN_RISK_IDS, UNLIMITED_APPROVAL_RISK, reasonForRisk } from '../../src';

describe('CLI e2e: --explain', () => {
  it('prints the id, its severity and its reason, and exits 0', () => {
    const res = runCli(['--explain', UNLIMITED_APPROVAL_RISK]);
    expect(res.status).toBe(0);
    expect(res.stdout.split('\n').filter(Boolean)).toEqual([
      UNLIMITED_APPROVAL_RISK,
      '  severity: high',
      `  reason: ${reasonForRisk(UNLIMITED_APPROVAL_RISK)}`,
    ]);
  });

  it('prints the same detail as JSON with --json', () => {
    const res = runCli(['--explain=burn_to_zero_address', '--json']);
    expect(res.status).toBe(0);
    expect(JSON.parse(res.stdout)).toEqual({
      id: 'burn_to_zero_address',
      reason: reasonForRisk('burn_to_zero_address'),
      severity: 'warn',
    });
  });

  it('accepts upper case and does not need a payload', () => {
    const res = runCli(['--explain', 'UNLIMITED_APPROVAL']);
    expect(res.status).toBe(0);
    expect(res.stdout.startsWith(UNLIMITED_APPROVAL_RISK)).toBe(true);
  });

  it('explains each severity group that --list-risks shows', () => {
    for (const id of [KNOWN_RISK_IDS[0], KNOWN_RISK_IDS[1], KNOWN_RISK_IDS[KNOWN_RISK_IDS.length - 1]]) {
      const res = runCli(['--explain', id, '--json']);
      expect(res.status).toBe(0);
      expect(JSON.parse(res.stdout).id).toBe(id);
    }
  });

  it('exits 1 on an unknown id and lists the known ones', () => {
    const res = runCli(['--explain', 'unlimited_aproval']);
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/Unknown risk id "unlimited_aproval"/);
    expect(res.stderr).toContain(UNLIMITED_APPROVAL_RISK);
  });

  it('exits 1 when the id is missing', () => {
    const res = runCli(['--explain']);
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/--explain needs a risk id/);
  });

  it('is listed in --help', () => {
    const res = runCli(['--help']);
    expect(res.stdout).toContain('--explain <risk-id>');
  });
});
