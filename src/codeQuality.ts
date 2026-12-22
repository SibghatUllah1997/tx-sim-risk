import { createHash } from 'node:crypto';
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

/**
 * Code Climate / GitLab Code Quality severities. `high` is major,
 * `warn` is minor, `info` stays info.
 */
export type CodeQualitySeverity = 'info' | 'minor' | 'major' | 'critical' | 'blocker';

/** One GitLab Code Quality issue (Code Climate spec). */
export type CodeQualityIssue = {
  description: string;
  check_name: string;
  fingerprint: string;
  severity: CodeQualitySeverity;
  location: {
    path: string;
    lines: { begin: number };
  };
};

/**
 * Map report severity onto the Code Climate levels GitLab renders
 * in a merge-request widget.
 */
export function codeQualitySeverityFor(
  severity: RiskSeverity
): CodeQualitySeverity {
  if (severity === 'high') return 'major';
  if (severity === 'warn') return 'minor';
  return 'info';
}

/**
 * Stable SHA-256 so GitLab can track the same finding across runs.
 * Path is part of the hash so a batch item does not collide with
 * another payload that has the same risk id.
 */
export function codeQualityFingerprint(
  checkName: string,
  path: string,
  description: string
): string {
  return createHash('sha256')
    .update(`${checkName}\0${path}\0${description}`)
    .digest('hex');
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function issueFromDetail(
  detail: RiskDetail,
  path: string
): CodeQualityIssue {
  const description = `${detail.id}: ${detail.reason}`;
  return {
    description,
    check_name: detail.id,
    fingerprint: codeQualityFingerprint(detail.id, path, description),
    severity: codeQualitySeverityFor(detail.severity),
    location: { path, lines: { begin: 1 } },
  };
}

const UNKNOWN_DETAIL: RiskDetail = {
  id: 'unsupported_payload',
  severity: 'info',
  reason: UNKNOWN_COPY,
};

function issuesFromReport(
  report: JsonReport | null | undefined,
  path: string
): CodeQualityIssue[] {
  if (!report) return [issueFromDetail(UNKNOWN_DETAIL, path)];
  return detailsFor(report).map((detail) => issueFromDetail(detail, path));
}

function render(issues: readonly CodeQualityIssue[]): string {
  return `${JSON.stringify(issues, null, 2)}\n`;
}

/**
 * GitLab Code Quality JSON for one decoded report. Each risk is an
 * issue so a merge-request widget can list them; a clean report is
 * `[]`; an unknown payload is one info-level `unsupported_payload`.
 */
export function formatCodeQualityReport(
  report: JsonReport | null | undefined
): string {
  return render(issuesFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One issue list for a batch. Location `path` is `payload 1`,
 * `payload 2`, … so GitLab can tell the inputs apart.
 */
export function formatCodeQualityBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const issues = reports.flatMap((report, index) =>
    issuesFromReport(report, `payload ${index + 1}`)
  );
  return render(issues);
}

/**
 * Code Quality JSON for `--diff`: only risks the candidate adds. A
 * no-change diff is `[]`.
 */
export function formatCodeQualityDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) =>
      issueFromDetail(detail, 'diff')
    )
  );
}
