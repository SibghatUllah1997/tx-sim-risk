import { describeRisks, highestSeverity, isKnownRiskId, KNOWN_RISK_IDS } from './risks';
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
