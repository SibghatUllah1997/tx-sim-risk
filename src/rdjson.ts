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

/** reviewdog RDJSON `source` so a consumer can name this tool. */
export const RDJSON_SOURCE = {
  name: 'tx-sim-risk',
  url: 'https://github.com/SibghatUllah1997/tx-sim-risk',
} as const;

/** reviewdog Diagnostic Result JSON severities. */
export type RdjsonSeverity = 'ERROR' | 'WARNING' | 'INFO';

/** One reviewdog diagnostic (location + message + optional code). */
export type RdjsonDiagnostic = {
  message: string;
  location: {
    path: string;
    range: { start: { line: number; column: number } };
  };
  severity: RdjsonSeverity;
  code: { value: string };
};

/** reviewdog Diagnostic Result JSON document. */
export type RdjsonResult = {
  source: { name: string; url: string };
  diagnostics: RdjsonDiagnostic[];
};

/**
 * Map report severity onto RDJSON: `high` is ERROR, `warn` is WARNING,
 * `info` is INFO.
 */
export function rdjsonSeverityFor(severity: RiskSeverity): RdjsonSeverity {
  if (severity === 'high') return 'ERROR';
  if (severity === 'warn') return 'WARNING';
  return 'INFO';
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function diagnosticFromDetail(
  detail: RiskDetail,
  path: string
): RdjsonDiagnostic {
  return {
    message: `${detail.id}: ${detail.reason}`,
    location: {
      path,
      range: { start: { line: 1, column: 1 } },
    },
    severity: rdjsonSeverityFor(detail.severity),
    code: { value: detail.id },
  };
}

const UNKNOWN_DETAIL: RiskDetail = {
  id: 'unsupported_payload',
  severity: 'info',
  reason: UNKNOWN_COPY,
};

function diagnosticsFromReport(
  report: JsonReport | null | undefined,
  path: string
): RdjsonDiagnostic[] {
  if (!report) return [diagnosticFromDetail(UNKNOWN_DETAIL, path)];
  return detailsFor(report).map((detail) => diagnosticFromDetail(detail, path));
}

function render(diagnostics: readonly RdjsonDiagnostic[]): string {
  const result: RdjsonResult = {
    source: { name: RDJSON_SOURCE.name, url: RDJSON_SOURCE.url },
    diagnostics: [...diagnostics],
  };
  return `${JSON.stringify(result, null, 2)}\n`;
}

/**
 * reviewdog RDJSON for one decoded report. Each risk is a diagnostic so
 * reviewdog can list them; a clean report is an empty diagnostics list;
 * an unknown payload is one INFO `unsupported_payload`.
 */
export function formatRdjsonReport(
  report: JsonReport | null | undefined
): string {
  return render(diagnosticsFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One diagnostic list for a batch. Location `path` is `payload 1`,
 * `payload 2`, … so reviewdog can tell the inputs apart.
 */
export function formatRdjsonBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const diagnostics = reports.flatMap((report, index) =>
    diagnosticsFromReport(report, `payload ${index + 1}`)
  );
  return render(diagnostics);
}

/**
 * RDJSON for `--diff`: only risks the candidate adds. A no-change
 * diff is an empty diagnostics list.
 */
export function formatRdjsonDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) =>
      diagnosticFromDetail(detail, 'diff')
    )
  );
}
