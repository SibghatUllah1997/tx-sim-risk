import type { TxDiff } from './diff';
import type { JsonReport } from './report';
import { describeRisks, type RiskDetail } from './risks';

/** Same unknown-payload copy the CLI and other reports use. */
const UNKNOWN_COPY =
  'Unsupported or unknown transaction data for current decoders.';

const HEADER = 'severity,id,reason';
const BATCH_HEADER = 'payload,severity,id,reason';

/**
 * RFC 4180 field quoting: wrap a value that contains a comma, quote, or
 * newline, and double any embedded quotes so a reason cannot split a row.
 */
export function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function row(fields: readonly string[]): string {
  return fields.map(escapeCsvField).join(',');
}

function joinCsv(lines: readonly string[]): string {
  return `${lines.join('\n')}\n`;
}

function findingRows(details: readonly RiskDetail[]): string[] {
  return details.map((detail) =>
    row([detail.severity, detail.id, detail.reason])
  );
}

/**
 * CSV findings table for one decoded report. A clean report is the header
 * alone; an unknown payload is one `unsupported_payload` row.
 */
export function formatCsvReport(
  report: JsonReport | null | undefined
): string {
  if (!report) {
    return joinCsv([
      HEADER,
      row(['info', 'unsupported_payload', UNKNOWN_COPY]),
    ]);
  }
  return joinCsv([HEADER, ...findingRows(detailsFor(report))]);
}

/**
 * CSV for a batch: one findings row per risk, with a 1-based `payload`
 * column. Clean payloads add no rows; unknown payloads still get one.
 */
export function formatCsvBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const lines = [BATCH_HEADER];
  reports.forEach((report, index) => {
    const payload = String(index + 1);
    if (!report) {
      lines.push(row([payload, 'info', 'unsupported_payload', UNKNOWN_COPY]));
      return;
    }
    for (const detail of detailsFor(report)) {
      lines.push(row([payload, detail.severity, detail.id, detail.reason]));
    }
  });
  return joinCsv(lines);
}

/**
 * CSV for `--diff`: only risks the candidate adds. A no-change diff is
 * the header alone.
 */
export function formatCsvDiff(diff: TxDiff): string {
  return joinCsv([HEADER, ...findingRows(describeRisks(diff.addedRisks))]);
}
