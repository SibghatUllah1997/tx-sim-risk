import type { TxDiff } from './diff';
import { escapeXml } from './junit';
import type { JsonReport } from './report';
import {
  describeRisks,
  type RiskDetail,
  type RiskSeverity,
} from './risks';

/** Same unknown-payload copy the CLI and other reports use. */
const UNKNOWN_COPY =
  'Unsupported or unknown transaction data for current decoders.';

/** Checkstyle `severity` values Jenkins and GitLab ingest. */
export type CheckstyleSeverity = 'error' | 'warning' | 'info';

/**
 * Map report severity onto Checkstyle: `high` is error, `warn` is
 * warning, `info` stays info.
 */
export function checkstyleSeverityFor(
  severity: RiskSeverity
): CheckstyleSeverity {
  if (severity === 'high') return 'error';
  if (severity === 'warn') return 'warning';
  return 'info';
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function attr(name: string, value: string | number): string {
  return `${name}="${escapeXml(String(value))}"`;
}

function errorLine(detail: RiskDetail): string {
  const severity = checkstyleSeverityFor(detail.severity);
  const message = `${detail.id}: ${detail.reason}`;
  return `    <error ${attr('line', 1)} ${attr('column', 1)} ${attr('severity', severity)} ${attr('message', message)} ${attr('source', `tx-sim-risk.${detail.id}`)}/>`;
}

function fileBlock(name: string, errors: readonly string[]): string {
  if (errors.length === 0) {
    return `  <file ${attr('name', name)}/>`;
  }
  return [
    `  <file ${attr('name', name)}>`,
    ...errors,
    '  </file>',
  ].join('\n');
}

function render(files: readonly string[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<checkstyle version="4.3">',
    ...files,
    '</checkstyle>',
    '',
  ].join('\n');
}

function fileFromReport(
  report: JsonReport | null | undefined,
  name: string
): string {
  if (!report) {
    return fileBlock(name, [
      errorLine({
        id: 'unsupported_payload',
        severity: 'info',
        reason: UNKNOWN_COPY,
      }),
    ]);
  }
  return fileBlock(name, detailsFor(report).map(errorLine));
}

/**
 * Checkstyle XML for one decoded report. Each risk is an `<error>` so
 * Jenkins or GitLab can list them; a clean report is an empty `<file>`;
 * an unknown payload is one info-level `unsupported_payload`.
 */
export function formatCheckstyleReport(
  report: JsonReport | null | undefined
): string {
  return render([fileFromReport(report, report?.type ?? 'unknown')]);
}

/**
 * One `<file>` per payload in a batch (`payload 1`, `payload 2`, …).
 */
export function formatCheckstyleBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const files = reports.map((report, index) =>
    fileFromReport(report, `payload ${index + 1}`)
  );
  return render(files);
}

/**
 * Checkstyle XML for `--diff`: only risks the candidate adds. A
 * no-change diff is an empty `<file name="diff"/>`.
 */
export function formatCheckstyleDiff(diff: TxDiff): string {
  if (diff.addedRisks.length === 0) {
    return render([fileBlock('diff', [])]);
  }
  return render([
    fileBlock('diff', describeRisks(diff.addedRisks).map(errorLine)),
  ]);
}
