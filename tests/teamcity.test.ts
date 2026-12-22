import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  escapeTeamcity,
  formatTeamcityBatch,
  formatTeamcityDiff,
  formatTeamcityReport,
  teamcitySeverityFor,
} from '../src/teamcity';
import {
  BURN_TO_ZERO_ADDRESS_RISK,
  RISK_REASONS,
  UNLIMITED_APPROVAL_RISK,
  generateJsonReportFromAny,
  type JsonReport,
} from '../src';
import { MAX_UINT, ROUTER, approveCalldata, transferCalldata } from './e2e/fixtures';

const HIGH = approveCalldata(ROUTER, MAX_UINT);
const WARN = transferCalldata('0'.repeat(40), '1');
const CLEAN = approveCalldata(ROUTER, '64');

describe('teamcitySeverityFor', () => {
  it('maps high to ERROR, warn to WARNING, and info to INFO', () => {
    expect(teamcitySeverityFor('high')).toBe('ERROR');
    expect(teamcitySeverityFor('warn')).toBe('WARNING');
    expect(teamcitySeverityFor('info')).toBe('INFO');
  });
});

describe('escapeTeamcity', () => {
  it('escapes pipes, quotes, brackets, and newlines', () => {
    expect(escapeTeamcity('plain')).toBe('plain');
    expect(escapeTeamcity("a|b'c[d]e")).toBe("a||b|'c|[d|]e");
    expect(escapeTeamcity('a\nb\r')).toBe('a|nb|r');
  });
});

describe('formatTeamcityReport', () => {
  it('emits a type then an ERROR inspection for an unlimited approval', () => {
    const text = formatTeamcityReport(generateJsonReportFromAny(HIGH));
    expect(text.startsWith('##teamcity[inspectionType ')).toBe(true);
    expect(text).toContain(`id='${UNLIMITED_APPROVAL_RISK}'`);
    expect(text).toContain("category='tx-sim-risk'");
    expect(text).toContain(`typeId='${UNLIMITED_APPROVAL_RISK}'`);
    expect(text).toContain("file='erc20_approve'");
    expect(text).toContain("SEVERITY='ERROR'");
    expect(text).toContain(escapeTeamcity(RISK_REASONS[UNLIMITED_APPROVAL_RISK]));
    expect(text.endsWith('\n')).toBe(true);
    expect(text).not.toContain('unsupported_payload');
  });

  it('prints nothing for a clean report', () => {
    expect(formatTeamcityReport(generateJsonReportFromAny(CLEAN))).toBe('');
  });

  it('emits an INFO unsupported_payload for an unknown payload', () => {
    const text = formatTeamcityReport(null);
    expect(text).toContain("id='unsupported_payload'");
    expect(text).toContain("typeId='unsupported_payload'");
    expect(text).toContain("SEVERITY='INFO'");
    expect(text).toContain("file='unknown'");
    expect(text).toContain(
      escapeTeamcity(
        'Unsupported or unknown transaction data for current decoders.'
      )
    );
    expect(formatTeamcityReport(undefined)).toContain('unsupported_payload');
  });

  it('escapes a reason that contains quotes, pipes, and brackets', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom',
          severity: 'warn' as const,
          reason: "a | b ' [c]",
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const text = formatTeamcityReport(tampered);
    expect(text).toContain("SEVERITY='WARNING'");
    expect(text).toContain("a || b |' |[c|]");
    expect(text).not.toContain("a | b ' [c]");
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const text = formatTeamcityReport(stripped);
    expect(text).toContain(`typeId='${BURN_TO_ZERO_ADDRESS_RISK}'`);
    expect(text).toContain("SEVERITY='WARNING'");
    expect(text).toContain(escapeTeamcity(RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]));
  });
});

describe('formatTeamcityBatch', () => {
  it('uses a payload-N file field and skips clean reports', () => {
    const text = formatTeamcityBatch([
      generateJsonReportFromAny(HIGH),
      null,
      generateJsonReportFromAny(CLEAN),
      generateJsonReportFromAny(WARN),
    ]);
    expect(text).toContain(`id='${UNLIMITED_APPROVAL_RISK}'`);
    expect(text).toContain("id='unsupported_payload'");
    expect(text).toContain(`id='${BURN_TO_ZERO_ADDRESS_RISK}'`);
    expect(text).toContain("file='payload 1'");
    expect(text).toContain("file='payload 2'");
    expect(text).not.toContain("file='payload 3'");
    expect(text).toContain("file='payload 4'");
  });
});

describe('formatTeamcityDiff', () => {
  it('inspects only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const text = formatTeamcityDiff(diffReports(baseline, candidate));
    expect(text).toContain(`typeId='${UNLIMITED_APPROVAL_RISK}'`);
    expect(text).toContain("file='diff'");
    expect(text).toContain("SEVERITY='ERROR'");
  });

  it('prints nothing when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    expect(formatTeamcityDiff(diffReports(report, report))).toBe('');
  });
});
