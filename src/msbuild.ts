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

/** MSBuild diagnostic kind used in `file(line,col): kind CODE: message`. */
export type MsbuildDiagnosticKind = 'error' | 'warning' | 'message';

/**
 * Map report severity onto MSBuild diagnostics: `high` is error, `warn`
 * is warning, `info` is message.
 */
export function msbuildKindFor(severity: RiskSeverity): MsbuildDiagnosticKind {
  if (severity === 'high') return 'error';
  if (severity === 'warn') return 'warning';
  return 'message';
}

/**
 * Collapse CR/LF so a reason cannot split a diagnostic across lines and
 * break an MSBuild / Visual Studio matcher.
 */
export function escapeMsbuildMessage(value: string): string {
  return value.replace(/\r\n|\r|\n/g, ' ');
}

/**
 * Keep parentheses out of the file field so `file(line,col)` stays
 * unambiguous for a matcher.
 */
export function escapeMsbuildPath(value: string): string {
  return escapeMsbuildMessage(value).replace(/[()]/g, '_');
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function diagnosticLine(detail: RiskDetail, path: string): string {
  const kind = msbuildKindFor(detail.severity);
  const file = escapeMsbuildPath(path);
  const message = escapeMsbuildMessage(detail.reason);
  return `${file}(1,1): ${kind} ${detail.id}: ${message}`;
}

function linesFromReport(
  report: JsonReport | null | undefined,
  path: string
): string[] {
  if (!report) {
    return [
      diagnosticLine(
        {
          id: 'unsupported_payload',
          severity: 'info',
          reason: UNKNOWN_COPY,
        },
        path
      ),
    ];
  }
  return detailsFor(report).map((detail) => diagnosticLine(detail, path));
}

function render(lines: readonly string[]): string {
  if (lines.length === 0) return '';
  return `${lines.join('\n')}\n`;
}

/**
 * MSBuild diagnostics for one decoded report. Each risk is one
 * `file(line,col): kind CODE: message` line so Visual Studio, Rider, or
 * a VS Code problem matcher can parse them; a clean report is empty; an
 * unknown payload is one message-level `unsupported_payload`.
 */
export function formatMsbuildReport(
  report: JsonReport | null | undefined
): string {
  return render(linesFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One diagnostic per risk in a batch. The file field is `payload 1`,
 * `payload 2`, … so a matcher can tell the inputs apart.
 */
export function formatMsbuildBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const lines = reports.flatMap((report, index) =>
    linesFromReport(report, `payload ${index + 1}`)
  );
  return render(lines);
}

/**
 * MSBuild diagnostics for `--diff`: only risks the candidate adds. A
 * no-change diff is empty.
 */
export function formatMsbuildDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) =>
      diagnosticLine(detail, 'diff')
    )
  );
}
