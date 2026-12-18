import { describe, it, expect } from 'vitest';
import {
  escapeGithubWorkflow,
  formatGithubAnnotation,
  formatGithubAnnotations,
  formatGithubDiffAnnotations,
  githubLevelForSeverity,
} from '../src/github';
import {
  BURN_TO_ZERO_ADDRESS_RISK,
  RISK_REASONS,
  UNLIMITED_APPROVAL_RISK,
  generateJsonReportFromAny,
} from '../src';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './e2e/fixtures';

describe('githubLevelForSeverity', () => {
  it('maps high to error, warn to warning, and info to notice', () => {
    expect(githubLevelForSeverity('high')).toBe('error');
    expect(githubLevelForSeverity('warn')).toBe('warning');
    expect(githubLevelForSeverity('info')).toBe('notice');
  });
});

describe('escapeGithubWorkflow', () => {
  it('percent-encodes percent, CR, and LF so a command stays on one line', () => {
    expect(escapeGithubWorkflow('100% done\r\nnext')).toBe('100%25 done%0D%0Anext');
    expect(escapeGithubWorkflow('plain text')).toBe('plain text');
  });
});

describe('formatGithubAnnotation', () => {
  it('emits a workflow command with the risk id as the title', () => {
    expect(
      formatGithubAnnotation({
        id: UNLIMITED_APPROVAL_RISK,
        severity: 'high',
        reason: RISK_REASONS[UNLIMITED_APPROVAL_RISK],
      })
    ).toBe(
      `::error title=${UNLIMITED_APPROVAL_RISK}::${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
  });

  it('prefixes the reason with where when a batch item is named', () => {
    expect(
      formatGithubAnnotation(
        {
          id: BURN_TO_ZERO_ADDRESS_RISK,
          severity: 'warn',
          reason: RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK],
        },
        'payload 2'
      )
    ).toBe(
      `::warning title=${BURN_TO_ZERO_ADDRESS_RISK}::payload 2: ${RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]}`
    );
  });

  it('escapes a reason that contains percent or a newline', () => {
    expect(
      formatGithubAnnotation({
        id: 'custom',
        severity: 'info',
        reason: 'split\n50%',
      })
    ).toBe('::notice title=custom::split%0A50%25');
  });
});

describe('formatGithubAnnotations', () => {
  it('returns one command per risk on a decoded report', () => {
    const report = generateJsonReportFromAny(approveCalldata(ROUTER, MAX_UINT));
    const lines = formatGithubAnnotations(report);
    expect(lines.some((line) => line.startsWith(`::error title=${UNLIMITED_APPROVAL_RISK}::`))).toBe(
      true
    );
    expect(lines).toHaveLength(report!.risks.length);
  });

  it('names the payload in a batch and stays silent for unknown or clean reports', () => {
    const warn = generateJsonReportFromAny(transferCalldata('0'.repeat(40), '1'));
    const named = formatGithubAnnotations(warn, 'payload 1');
    expect(named[0]).toContain('payload 1: ');
    expect(named[0]?.startsWith('::warning title=')).toBe(true);

    expect(formatGithubAnnotations(null)).toEqual([]);
    expect(formatGithubAnnotations(undefined)).toEqual([]);
    const clean = generateJsonReportFromAny(approveCalldata(ROUTER, '64'));
    expect(clean!.risks).toEqual([]);
    expect(formatGithubAnnotations(clean)).toEqual([]);
  });
});

describe('formatGithubDiffAnnotations', () => {
  it('keeps only risks the candidate adds', () => {
    const candidate = generateJsonReportFromAny(approveCalldata(ROUTER, MAX_UINT));
    const lines = formatGithubDiffAnnotations(candidate, [UNLIMITED_APPROVAL_RISK]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`title=${UNLIMITED_APPROVAL_RISK}`);

    expect(formatGithubDiffAnnotations(candidate, [])).toEqual([]);
    expect(formatGithubDiffAnnotations(null, [UNLIMITED_APPROVAL_RISK])).toEqual([]);
  });
});
