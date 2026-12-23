import { describe, it, expect } from 'vitest';
import { diffReports } from '../src/diff';
import {
  azureTypeFor,
  escapeAzure,
  escapeAzureProperty,
  formatAzureBatch,
  formatAzureDiff,
  formatAzureReport,
} from '../src/azure';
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

describe('azureTypeFor', () => {
  it('maps high to error, and warn and info to warning', () => {
    expect(azureTypeFor('high')).toBe('error');
    expect(azureTypeFor('warn')).toBe('warning');
    expect(azureTypeFor('info')).toBe('warning');
  });
});

describe('escapeAzure', () => {
  it('encodes percent, CR, LF, and closing brackets', () => {
    expect(escapeAzure('plain')).toBe('plain');
    expect(escapeAzure('a%b\nc\rd]e')).toBe('a%AZP25b%0Ac%0Dd%5De');
  });

  it('encodes percent first so later encodings are not re-encoded', () => {
    expect(escapeAzure('%\n')).toBe('%AZP25%0A');
    expect(escapeAzure('%0A')).toBe('%AZP250A');
  });
});

describe('escapeAzureProperty', () => {
  it('also encodes semicolons so a property cannot split the command', () => {
    expect(escapeAzureProperty('a;b]c')).toBe('a%3Bb%5Dc');
  });
});

describe('formatAzureReport', () => {
  it('emits an error logissue for an unlimited approval', () => {
    const text = formatAzureReport(generateJsonReportFromAny(HIGH));
    expect(text.startsWith('##vso[task.logissue type=error;')).toBe(true);
    expect(text).toContain('sourcepath=erc20_approve;');
    expect(text).toContain('linenumber=1;');
    expect(text).toContain('columnnumber=1;');
    expect(text).toContain(`code=${UNLIMITED_APPROVAL_RISK}]`);
    expect(text).toContain(
      `${UNLIMITED_APPROVAL_RISK}: ${RISK_REASONS[UNLIMITED_APPROVAL_RISK]}`
    );
    expect(text.endsWith('\n')).toBe(true);
    expect(text).not.toContain('unsupported_payload');
  });

  it('prints nothing for a clean report', () => {
    expect(formatAzureReport(generateJsonReportFromAny(CLEAN))).toBe('');
  });

  it('emits a warning unsupported_payload for an unknown payload', () => {
    const text = formatAzureReport(null);
    expect(text).toContain('type=warning;');
    expect(text).toContain('sourcepath=unknown;');
    expect(text).toContain('code=unsupported_payload]');
    expect(text).toContain(
      'Unsupported or unknown transaction data for current decoders.'
    );
    expect(formatAzureReport(undefined)).toContain('unsupported_payload');
  });

  it('escapes a reason that contains brackets, percents, and newlines', () => {
    const report = generateJsonReportFromAny(CLEAN)!;
    const tampered = {
      ...report,
      risks: ['custom'],
      riskDetails: [
        {
          id: 'custom',
          severity: 'warn' as const,
          reason: 'a] b% c\n;d',
        },
      ],
      severity: 'warn' as const,
    } as JsonReport;
    const text = formatAzureReport(tampered);
    expect(text).toContain('type=warning;');
    expect(text).toContain('a%5D b%AZP25 c%0A;d');
    expect(text).not.toContain('a] b% c');
    expect(text.split('\n').filter((line) => line.startsWith('##vso[')).length).toBe(
      1
    );
  });

  it('falls back to describeRisks when riskDetails is empty', () => {
    const report = generateJsonReportFromAny(WARN)!;
    const stripped = { ...report, riskDetails: [] } as JsonReport;
    const text = formatAzureReport(stripped);
    expect(text).toContain(`code=${BURN_TO_ZERO_ADDRESS_RISK}]`);
    expect(text).toContain('type=warning;');
    expect(text).toContain(RISK_REASONS[BURN_TO_ZERO_ADDRESS_RISK]);
  });
});

describe('formatAzureBatch', () => {
  it('uses a payload-N sourcepath and skips clean reports', () => {
    const text = formatAzureBatch([
      generateJsonReportFromAny(HIGH),
      null,
      generateJsonReportFromAny(CLEAN),
      generateJsonReportFromAny(WARN),
    ]);
    expect(text).toContain(`code=${UNLIMITED_APPROVAL_RISK}]`);
    expect(text).toContain('code=unsupported_payload]');
    expect(text).toContain(`code=${BURN_TO_ZERO_ADDRESS_RISK}]`);
    expect(text).toContain('sourcepath=payload 1;');
    expect(text).toContain('sourcepath=payload 2;');
    expect(text).not.toContain('sourcepath=payload 3;');
    expect(text).toContain('sourcepath=payload 4;');
  });
});

describe('formatAzureDiff', () => {
  it('logs only risks the candidate adds', () => {
    const baseline = generateJsonReportFromAny(approveCalldata(ROUTER, '0a'))!;
    const candidate = generateJsonReportFromAny(HIGH)!;
    const text = formatAzureDiff(diffReports(baseline, candidate));
    expect(text).toContain(`code=${UNLIMITED_APPROVAL_RISK}]`);
    expect(text).toContain('sourcepath=diff;');
    expect(text).toContain('type=error;');
  });

  it('prints nothing when the candidate adds nothing', () => {
    const report = generateJsonReportFromAny(HIGH)!;
    expect(formatAzureDiff(diffReports(report, report))).toBe('');
  });
});
