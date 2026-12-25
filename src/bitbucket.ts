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

/** Reporter / title Bitbucket shows on a Code Insights report. */
export const BITBUCKET_REPORTER = 'tx-sim-risk';

/** Project URL Bitbucket can link from the report. */
export const BITBUCKET_REPORT_LINK =
  'https://github.com/SibghatUllah1997/tx-sim-risk';

/** Bitbucket Code Insights annotation severities. */
export type BitbucketSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

/** Bitbucket Code Insights annotation types. Risk findings are vulnerabilities. */
export type BitbucketAnnotationType = 'VULNERABILITY' | 'CODE_SMELL' | 'BUG';

/** Bitbucket Code Insights report result. */
export type BitbucketResult = 'PASSED' | 'FAILED' | 'PENDING';

/** One Code Insights annotation. */
export type BitbucketAnnotation = {
  external_id: string;
  title: string;
  annotation_type: BitbucketAnnotationType;
  summary: string;
  severity: BitbucketSeverity;
  path: string;
  line: number;
};

/** One numeric data point on a Code Insights report. */
export type BitbucketDataPoint = {
  title: string;
  type: 'NUMBER';
  value: number;
};

/** Combined Code Insights report plus annotations, ready to upload. */
export type BitbucketReport = {
  title: string;
  details: string;
  report_type: 'SECURITY';
  reporter: string;
  link: string;
  result: BitbucketResult;
  data: BitbucketDataPoint[];
  annotations: BitbucketAnnotation[];
};

/**
 * Map report severity onto Bitbucket: `high` is HIGH, `warn` is MEDIUM,
 * `info` is LOW.
 */
export function bitbucketSeverityFor(
  severity: RiskSeverity
): BitbucketSeverity {
  if (severity === 'high') return 'HIGH';
  if (severity === 'warn') return 'MEDIUM';
  return 'LOW';
}

/**
 * Stable SHA-256 so Bitbucket can track the same annotation across
 * runs. Path is part of the hash so a batch item does not collide
 * with another payload that has the same risk id.
 */
export function bitbucketExternalId(
  title: string,
  path: string,
  summary: string
): string {
  return createHash('sha256')
    .update(`${title}\0${path}\0${summary}`)
    .digest('hex');
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  return value.slice(0, max);
}

function annotationFromDetail(
  detail: RiskDetail,
  path: string
): BitbucketAnnotation {
  const summary = clip(`${detail.id}: ${detail.reason}`, 2000);
  return {
    external_id: bitbucketExternalId(detail.id, path, summary),
    title: clip(detail.id, 450),
    annotation_type: 'VULNERABILITY',
    summary,
    severity: bitbucketSeverityFor(detail.severity),
    path,
    line: 1,
  };
}

const UNKNOWN_DETAIL: RiskDetail = {
  id: 'unsupported_payload',
  severity: 'info',
  reason: UNKNOWN_COPY,
};

function annotationsFromReport(
  report: JsonReport | null | undefined,
  path: string
): BitbucketAnnotation[] {
  if (!report) return [annotationFromDetail(UNKNOWN_DETAIL, path)];
  return detailsFor(report).map((detail) =>
    annotationFromDetail(detail, path)
  );
}

function findingWord(count: number): string {
  return count === 1 ? 'finding' : 'findings';
}

function render(annotations: readonly BitbucketAnnotation[]): string {
  const count = annotations.length;
  const report: BitbucketReport = {
    title: BITBUCKET_REPORTER,
    details: `${count} ${findingWord(count)}`,
    report_type: 'SECURITY',
    reporter: BITBUCKET_REPORTER,
    link: BITBUCKET_REPORT_LINK,
    result: count === 0 ? 'PASSED' : 'FAILED',
    data: [{ title: 'Findings', type: 'NUMBER', value: count }],
    annotations: [...annotations],
  };
  return `${JSON.stringify(report, null, 2)}\n`;
}

/**
 * Bitbucket Code Insights JSON for one decoded report. Each risk is an
 * annotation so the Insights tab can list them; a clean report is
 * PASSED with empty annotations; an unknown payload is one LOW
 * `unsupported_payload`.
 */
export function formatBitbucketReport(
  report: JsonReport | null | undefined
): string {
  return render(annotationsFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One annotation list for a batch. Annotation `path` is `payload 1`,
 * `payload 2`, … so Bitbucket can tell the inputs apart.
 */
export function formatBitbucketBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const annotations = reports.flatMap((report, index) =>
    annotationsFromReport(report, `payload ${index + 1}`)
  );
  return render(annotations);
}

/**
 * Code Insights JSON for `--diff`: only risks the candidate adds. A
 * no-change diff is PASSED with empty annotations.
 */
export function formatBitbucketDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) =>
      annotationFromDetail(detail, 'diff')
    )
  );
}
