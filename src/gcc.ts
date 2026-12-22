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

/** GCC diagnostic kind used in `file:line:column: kind: message`. */
export type GccDiagnosticKind = 'error' | 'warning' | 'note';

/**
 * Map report severity onto GCC diagnostics: `high` is error, `warn` is
 * warning, `info` is note.
 */
export function gccKindFor(severity: RiskSeverity): GccDiagnosticKind {
  if (severity === 'high') return 'error';
  if (severity === 'warn') return 'warning';
  return 'note';
}

/**
 * Collapse CR/LF so a reason cannot split a diagnostic across lines and
 * break an editor's file:line:column matcher.
 */
export function escapeGccMessage(value: string): string {
  return value.replace(/\r\n|\r|\n/g, ' ');
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function diagnosticLine(detail: RiskDetail, path: string): string {
  const kind = gccKindFor(detail.severity);
  const message = escapeGccMessage(`${detail.id}: ${detail.reason}`);
  return `${path}:1:1: ${kind}: ${message}`;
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
 * GCC-style diagnostics for one decoded report. Each risk is one
 * `file:line:column: kind: message` line so an editor or reviewdog can
 * parse them; a clean report is empty; an unknown payload is one note.
 */
export function formatGccReport(
  report: JsonReport | null | undefined
): string {
  return render(linesFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One diagnostic per risk in a batch. The file field is `payload 1`,
 * `payload 2`, … so a matcher can tell the inputs apart.
 */
export function formatGccBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const lines = reports.flatMap((report, index) =>
    linesFromReport(report, `payload ${index + 1}`)
  );
  return render(lines);
}

/**
 * GCC diagnostics for `--diff`: only risks the candidate adds. A
 * no-change diff is empty.
 */
export function formatGccDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) =>
      diagnosticLine(detail, 'diff')
    )
  );
}
