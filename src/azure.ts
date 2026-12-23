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

/** Azure Pipelines `task.logissue` types. There is no info type. */
export type AzureIssueType = 'error' | 'warning';

/**
 * Map report severity onto Azure issues: `high` is error, `warn` and
 * `info` are warning (Azure Pipelines has no info issue type).
 */
export function azureTypeFor(severity: RiskSeverity): AzureIssueType {
  if (severity === 'high') return 'error';
  return 'warning';
}

/**
 * Encode a logging-command value so `%`, CR, LF, or `]` in a reason
 * cannot close the command or smuggle another one. `%` is encoded first
 * so the later replacements are not re-encoded.
 */
export function escapeAzure(value: string): string {
  return value
    .replace(/%/g, '%AZP25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A')
    .replace(/]/g, '%5D');
}

/**
 * Encode a property value. `;` is encoded too so a reason or path
 * cannot split `key=value;` pairs.
 */
export function escapeAzureProperty(value: string): string {
  return escapeAzure(value).replace(/;/g, '%3B');
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function issueLine(detail: RiskDetail, path: string): string {
  const type = azureTypeFor(detail.severity);
  const sourcepath = escapeAzureProperty(path);
  const code = escapeAzureProperty(detail.id);
  const message = escapeAzure(`${detail.id}: ${detail.reason}`);
  return `##vso[task.logissue type=${type};sourcepath=${sourcepath};linenumber=1;columnnumber=1;code=${code}]${message}`;
}

const UNKNOWN_DETAIL: RiskDetail = {
  id: 'unsupported_payload',
  severity: 'info',
  reason: UNKNOWN_COPY,
};

function linesFromReport(
  report: JsonReport | null | undefined,
  path: string
): string[] {
  if (!report) return [issueLine(UNKNOWN_DETAIL, path)];
  return detailsFor(report).map((detail) => issueLine(detail, path));
}

function render(lines: readonly string[]): string {
  if (lines.length === 0) return '';
  return `${lines.join('\n')}\n`;
}

/**
 * Azure Pipelines logging commands for one decoded report. Each risk is
 * a `##vso[task.logissue]` so the Issues tab can list them; a clean
 * report is empty; an unknown payload is one warning
 * `unsupported_payload`.
 */
export function formatAzureReport(
  report: JsonReport | null | undefined
): string {
  return render(linesFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One issue per risk in a batch. `sourcepath` is `payload 1`,
 * `payload 2`, … so Azure can tell the inputs apart.
 */
export function formatAzureBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const lines = reports.flatMap((report, index) =>
    linesFromReport(report, `payload ${index + 1}`)
  );
  return render(lines);
}

/**
 * Azure issues for `--diff`: only risks the candidate adds. A
 * no-change diff is empty.
 */
export function formatAzureDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) => issueLine(detail, 'diff'))
  );
}
