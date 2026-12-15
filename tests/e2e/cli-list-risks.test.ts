import { describe, it, expect } from 'vitest';
import { runCli, runCliJson } from './runCli';
import { MAX_UINT, ROUTER, approveCalldata } from './fixtures';
import { KNOWN_RISK_IDS, UNLIMITED_APPROVAL_RISK, parseIgnoreList } from '../../src';

describe('CLI e2e: --list-risks', () => {
  it('prints every known risk id under its severity and exits 0', () => {
    const res = runCli(['--list-risks']);
    expect(res.status).toBe(0);
    expect(res.stdout.split('\n')[0]).toBe(
      `${KNOWN_RISK_IDS.length} known risk ids (use with --ignore, --ignore-file or --only)`
    );
    expect(res.stdout).toMatch(/^high \(\d+\)$/m);
    expect(res.stdout).toContain(`  ${UNLIMITED_APPROVAL_RISK}: `);
    for (const id of KNOWN_RISK_IDS) expect(res.stdout).toContain(`  ${id}: `);
  });

  it('prints the same catalogue as JSON with --json', () => {
    const list = runCliJson(['--list-risks']);
    expect(list).toHaveLength(KNOWN_RISK_IDS.length);
    expect(list[0]).toEqual({
      id: expect.any(String),
      reason: expect.any(String),
      severity: 'high',
    });
    expect(list.map((r: { id: string }) => r.id).sort()).toEqual([...KNOWN_RISK_IDS].sort());
  });

  it('lists ids that --ignore accepts', () => {
    const ids = runCliJson(['--list-risks']).map((r: { id: string }) => r.id);
    expect(parseIgnoreList(ids.join(','))).toEqual(ids);
  });

  it('does not need a payload and ignores one if given', () => {
    const res = runCli([approveCalldata(ROUTER, MAX_UINT), '--list-risks']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('known risk ids');
  });

  it('is shown in --help', () => {
    expect(runCli(['--help']).stdout).toContain('--list-risks');
  });
});
