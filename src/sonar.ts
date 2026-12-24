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

/** Analyzer id SonarQube shows on imported issues. */
export const SONAR_ENGINE_ID = 'tx-sim-risk';

/**
 * SonarQube Generic Issue Import severities. `high` is CRITICAL,
 * `warn` is MAJOR, `info` is INFO.
 */
export type SonarSeverity = 'BLOCKER' | 'CRITICAL' | 'MAJOR' | 'MINOR' | 'INFO';

/** SonarQube issue types. Risk findings import as vulnerabilities. */
export type SonarIssueType = 'BUG' | 'VULNERABILITY' | 'CODE_SMELL';

/** One Generic Issue Import issue. */
export type SonarIssue = {
  engineId: string;
  ruleId: string;
  severity: SonarSeverity;
  type: SonarIssueType;
  primaryLocation: {
    message: string;
    filePath: string;
    textRange: { startLine: number };
  };
};

/** Generic Issue Import document. */
export type SonarReport = {
  issues: SonarIssue[];
};

/**
 * Map report severity onto SonarQube: `high` is CRITICAL, `warn` is
 * MAJOR, `info` is INFO.
 */
export function sonarSeverityFor(severity: RiskSeverity): SonarSeverity {
  if (severity === 'high') return 'CRITICAL';
  if (severity === 'warn') return 'MAJOR';
  return 'INFO';
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function issueFromDetail(detail: RiskDetail, filePath: string): SonarIssue {
  return {
    engineId: SONAR_ENGINE_ID,
    ruleId: detail.id,
    severity: sonarSeverityFor(detail.severity),
    type: 'VULNERABILITY',
    primaryLocation: {
      message: `${detail.id}: ${detail.reason}`,
      filePath,
      textRange: { startLine: 1 },
    },
  };
}

const UNKNOWN_DETAIL: RiskDetail = {
  id: 'unsupported_payload',
  severity: 'info',
  reason: UNKNOWN_COPY,
};

function issuesFromReport(
  report: JsonReport | null | undefined,
  filePath: string
): SonarIssue[] {
  if (!report) return [issueFromDetail(UNKNOWN_DETAIL, filePath)];
  return detailsFor(report).map((detail) => issueFromDetail(detail, filePath));
}

function render(issues: readonly SonarIssue[]): string {
  const report: SonarReport = { issues: [...issues] };
  return `${JSON.stringify(report, null, 2)}\n`;
}

/**
 * SonarQube Generic Issue Import JSON for one decoded report. Each
 * risk is an issue so the Issues tab can list them; a clean report is
 * `{ "issues": [] }`; an unknown payload is one INFO
 * `unsupported_payload`.
 */
export function formatSonarReport(
  report: JsonReport | null | undefined
): string {
  return render(issuesFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One issue list for a batch. `filePath` is `payload 1`, `payload 2`,
 * … so SonarQube can tell the inputs apart.
 */
export function formatSonarBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const issues = reports.flatMap((report, index) =>
    issuesFromReport(report, `payload ${index + 1}`)
  );
  return render(issues);
}

/**
 * Generic Issue Import JSON for `--diff`: only risks the candidate
 * adds. A no-change diff is `{ "issues": [] }`.
 */
export function formatSonarDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) =>
      issueFromDetail(detail, 'diff')
    )
  );
}
