import type { JsonReport } from './report';
import { describeRisks, type RiskDetail, type RiskSeverity } from './risks';

/** GitHub Actions workflow-command level for a finding. */
export type GithubAnnotationLevel = 'error' | 'warning' | 'notice';

/**
 * Map report severity onto the workflow-command levels GitHub renders
 * in a job log. `high` is an error, `warn` a warning, `info` a notice.
 */
export function githubLevelForSeverity(
  severity: RiskSeverity
): GithubAnnotationLevel {
  if (severity === 'high') return 'error';
  if (severity === 'warn') return 'warning';
  return 'notice';
}

/**
 * Percent-encode `%`, CR, and LF so a workflow command cannot be split
 * across lines or smuggle another command. GitHub decodes these on the
 * runner before showing the annotation.
 */
export function escapeGithubWorkflow(value: string): string {
  return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

/**
 * One `::level title=id::reason` line. `where` names a batch item
 * (`payload 2`) so a CI log can tell which input the finding came from.
 */
export function formatGithubAnnotation(
  detail: RiskDetail,
  where?: string
): string {
  const level = githubLevelForSeverity(detail.severity);
  const title = escapeGithubWorkflow(detail.id);
  const body = where ? `${where}: ${detail.reason}` : detail.reason;
  return `::${level} title=${title}::${escapeGithubWorkflow(body)}`;
}

/**
 * Workflow commands for every risk on a report. An unknown or empty
 * report produces no lines, so a clean payload stays silent on stderr.
 */
export function formatGithubAnnotations(
  report: JsonReport | null | undefined,
  where?: string
): string[] {
  if (!report) return [];
  const details =
    report.riskDetails && report.riskDetails.length > 0
      ? report.riskDetails
      : describeRisks(report.risks);
  return details.map((detail) => formatGithubAnnotation(detail, where));
}

/**
 * Workflow commands for `--diff`: only risks the candidate adds, so a
 * finding that was already on the baseline does not re-annotate the job.
 */
export function formatGithubDiffAnnotations(
  candidate: JsonReport | null | undefined,
  addedRisks: readonly string[]
): string[] {
  if (!candidate || addedRisks.length === 0) return [];
  const wanted = new Set(addedRisks);
  const details =
    candidate.riskDetails && candidate.riskDetails.length > 0
      ? candidate.riskDetails
      : describeRisks(candidate.risks);
  return details
    .filter((detail) => wanted.has(detail.id))
    .map((detail) => formatGithubAnnotation(detail));
}
