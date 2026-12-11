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
 * Split a comma-separated list of risk ids, as given to `--ignore`.
 * Blank items are dropped and repeats collapse. An id the decoder does not
 * emit is an error, so a typo cannot quietly waive nothing.
 */
export function parseIgnoreList(value: string): string[] {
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
    throw new Error('--ignore needs at least one risk id');
  }
  return ids;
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
