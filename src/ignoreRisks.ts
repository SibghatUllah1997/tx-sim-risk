import {
  describeRisks,
  highestSeverity,
  isKnownRiskId,
  KNOWN_RISK_IDS,
  severityAtLeast,
  severityForRisk,
  type RiskSeverity,
} from './risks';
import type { JsonReport } from './report';

/**
 * Split a comma-separated list of known risk ids. Blank items are dropped
 * and repeats collapse. An id the decoder does not emit is an error, so a
 * typo cannot quietly waive (or keep) nothing.
 */
function parseRiskIdCsv(value: string, emptyError: string): string[] {
  const ids: string[] = [];
  for (const raw of value.split(',')) {
    const id = raw.trim();
    if (id === '') continue;
    if (!isKnownRiskId(id)) {
      throw new Error(`Unknown risk id "${id}"; known ids: ${KNOWN_RISK_IDS.join(', ')}`);
    }
    if (!ids.includes(id)) ids.push(id);
  }
  if (ids.length === 0) {
    throw new Error(emptyError);
  }
  return ids;
}

/**
 * Split a comma-separated list of risk ids, as given to `--ignore`.
 * Blank items are dropped and repeats collapse. An id the decoder does not
 * emit is an error, so a typo cannot quietly waive nothing.
 */
export function parseIgnoreList(value: string): string[] {
  return parseRiskIdCsv(value, '--ignore needs at least one risk id');
}

/**
 * Split a comma-separated list of risk ids, as given to `--only`.
 * Same rules as {@link parseIgnoreList}: blanks and repeats collapse, and
 * an unknown id is an error so a typo cannot quietly keep an empty report.
 */
export function parseOnlyList(value: string): string[] {
  return parseRiskIdCsv(value, '--only needs at least one risk id');
}

/**
 * Read risk ids from the text of an ignore file, as given to `--ignore-file`.
 * One id per line; `#` starts a comment (on its own line or after an id) and
 * blank lines are skipped. Repeats collapse. An unknown id is an error that
 * names its line, and a file with no ids at all is an error too.
 */
export function parseIgnoreFile(text: string): string[] {
  const ids: string[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const id = lines[i]!.replace(/#.*$/, '').trim();
    if (id === '') continue;
    if (!isKnownRiskId(id)) {
      throw new Error(
        `Unknown risk id "${id}" on line ${i + 1}; known ids: ${KNOWN_RISK_IDS.join(', ')}`
      );
    }
    if (!ids.includes(id)) ids.push(id);
  }
  if (ids.length === 0) {
    throw new Error('the ignore file has no risk ids');
  }
  return ids;
}

/**
 * Drop the given risk ids from a report and recompute the details and the
 * severity roll-up. The decoded payload and simulation stay as they were.
 * Returns the same object when nothing matches.
 */
export function withoutRisks(report: JsonReport, ignore: readonly string[]): JsonReport {
  if (ignore.length === 0 || !report.risks.some((id) => ignore.includes(id))) return report;
  const risks = report.risks.filter((id) => !ignore.includes(id));
  return {
    ...report,
    risks,
    riskDetails: describeRisks(risks),
    severity: highestSeverity(risks),
  } as JsonReport;
}

/**
 * Keep only the given risk ids and recompute the details and the severity
 * roll-up. An empty list means the flag was not used, so the report is
 * unchanged. Returns the same object when every present risk is already
 * in the list.
 */
export function withOnlyRisks(report: JsonReport, only: readonly string[]): JsonReport {
  if (only.length === 0 || report.risks.every((id) => only.includes(id))) return report;
  const risks = report.risks.filter((id) => only.includes(id));
  return {
    ...report,
    risks,
    riskDetails: describeRisks(risks),
    severity: highestSeverity(risks),
  } as JsonReport;
}

/**
 * Keep only the risks at or above `min` and recompute the details and the
 * severity roll-up, like {@link withoutRisks} does for ids. `info` keeps
 * everything. Returns the same object when nothing is dropped.
 */
export function withMinSeverity(report: JsonReport, min: RiskSeverity): JsonReport {
  const risks = report.risks.filter((id) => severityAtLeast(severityForRisk(id), min));
  if (risks.length === report.risks.length) return report;
  return {
    ...report,
    risks,
    riskDetails: describeRisks(risks),
    severity: highestSeverity(risks),
  } as JsonReport;
}
