import type { TxDiff } from './diff';
import type { JsonReport } from './report';
import {
  describeRisks,
  type RiskDetail,
  type RiskSeverity,
} from './risks';

/** Same unknown-payload copy the CLI and other reports use. */
const UNKNOWN_COPY =
  'Unsupported or unknown transaction data for current decoders.';

/** TeamCity inspection `SEVERITY` values. */
export type TeamcitySeverity = 'ERROR' | 'WARNING' | 'INFO';

/**
 * Map report severity onto TeamCity inspections: `high` is ERROR,
 * `warn` is WARNING, `info` is INFO.
 */
export function teamcitySeverityFor(severity: RiskSeverity): TeamcitySeverity {
  if (severity === 'high') return 'ERROR';
  if (severity === 'warn') return 'WARNING';
  return 'INFO';
}

/**
 * Escape a TeamCity service-message value so a quote, pipe, or bracket
 * in a reason cannot close the message or smuggle another command.
 */
export function escapeTeamcity(value: string): string {
  return value
    .replace(/\|/g, '||')
    .replace(/'/g, "|'")
    .replace(/\[/g, '|[')
    .replace(/\]/g, '|]')
    .replace(/\r/g, '|r')
    .replace(/\n/g, '|n');
}

function attr(name: string, value: string | number): string {
  return `${name}='${escapeTeamcity(String(value))}'`;
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function uniqueDetails(details: readonly RiskDetail[]): RiskDetail[] {
  const seen = new Set<string>();
  const unique: RiskDetail[] = [];
  for (const detail of details) {
    if (seen.has(detail.id)) continue;
    seen.add(detail.id);
    unique.push(detail);
  }
  return unique;
}

function typeLine(detail: RiskDetail): string {
  return `##teamcity[inspectionType ${attr('id', detail.id)} ${attr('name', detail.id)} ${attr('description', detail.reason)} ${attr('category', 'tx-sim-risk')}]`;
}

function inspectionLine(detail: RiskDetail, file: string): string {
  const severity = teamcitySeverityFor(detail.severity);
  const message = `${detail.id}: ${detail.reason}`;
  return `##teamcity[inspection ${attr('typeId', detail.id)} ${attr('message', message)} ${attr('file', file)} ${attr('line', 1)} SEVERITY='${severity}']`;
}

const UNKNOWN_DETAIL: RiskDetail = {
  id: 'unsupported_payload',
  severity: 'info',
  reason: UNKNOWN_COPY,
};

type Finding = { detail: RiskDetail; file: string };

function findingsFromReport(
  report: JsonReport | null | undefined,
  file: string
): Finding[] {
  if (!report) return [{ detail: UNKNOWN_DETAIL, file }];
  return detailsFor(report).map((detail) => ({ detail, file }));
}

function render(findings: readonly Finding[]): string {
  if (findings.length === 0) return '';
  const types = uniqueDetails(findings.map((finding) => finding.detail)).map(
    typeLine
  );
  const inspections = findings.map((finding) =>
    inspectionLine(finding.detail, finding.file)
  );
  return `${[...types, ...inspections].join('\n')}\n`;
}

/**
 * TeamCity inspection messages for one decoded report. Each risk is an
 * inspection so the Inspections tab can list them; a clean report is
 * empty; an unknown payload is one INFO `unsupported_payload`.
 */
export function formatTeamcityReport(
  report: JsonReport | null | undefined
): string {
  return render(findingsFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One inspection per risk in a batch. The `file` attribute is
 * `payload 1`, `payload 2`, … so TeamCity can tell the inputs apart.
 */
export function formatTeamcityBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const findings = reports.flatMap((report, index) =>
    findingsFromReport(report, `payload ${index + 1}`)
  );
  return render(findings);
}

/**
 * TeamCity inspections for `--diff`: only risks the candidate adds. A
 * no-change diff is empty.
 */
export function formatTeamcityDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) => ({
      detail,
      file: 'diff',
    }))
  );
}
