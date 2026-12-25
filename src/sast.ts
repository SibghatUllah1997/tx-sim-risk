import { createHash } from 'node:crypto';
import type { TxDiff } from './diff';
import { readPackageVersion } from './packageInfo';
import type { JsonReport } from './report';
import {
  describeRisks,
  type RiskDetail,
  type RiskSeverity,
} from './risks';

/** Same unknown-payload copy the CLI and other reports use. */
const UNKNOWN_COPY =
  'Unsupported or unknown transaction data for current decoders.';

/** GitLab SAST report schema version this formatter emits. */
export const SAST_REPORT_VERSION = '15.0.7';

/** Analyzer / scanner id GitLab shows on imported vulnerabilities. */
export const SAST_SCANNER_ID = 'tx-sim-risk';

/** Project URL GitLab can link from the scanner. */
export const SAST_SCANNER_URL =
  'https://github.com/SibghatUllah1997/tx-sim-risk';

/**
 * Sentinel scan times so a report stays byte-stable. GitLab still
 * imports the vulnerabilities; it does not need a wall clock.
 */
export const SAST_SCAN_TIME = '1970-01-01T00:00:00';

/**
 * GitLab SAST severities. `high` is Critical, `warn` is Medium,
 * `info` is Info.
 */
export type SastSeverity =
  | 'Critical'
  | 'High'
  | 'Medium'
  | 'Low'
  | 'Info'
  | 'Unknown';

/** One GitLab SAST identifier (a custom rule id). */
export type SastIdentifier = {
  type: string;
  name: string;
  value: string;
};

/** One GitLab SAST vulnerability. */
export type SastVulnerability = {
  id: string;
  category: 'sast';
  name: string;
  message: string;
  description: string;
  severity: SastSeverity;
  scanner: { id: string; name: string };
  location: { file: string; start_line: number };
  identifiers: SastIdentifier[];
};

/** Analyzer or scanner block GitLab requires on `scan`. */
export type SastScanner = {
  id: string;
  name: string;
  url: string;
  vendor: { name: string };
  version: string;
};

/** GitLab SAST report document. */
export type SastReport = {
  version: string;
  scan: {
    analyzer: SastScanner;
    scanner: SastScanner;
    type: 'sast';
    start_time: string;
    end_time: string;
    status: 'success';
  };
  vulnerabilities: SastVulnerability[];
};

/**
 * Map report severity onto GitLab SAST: `high` is Critical, `warn` is
 * Medium, `info` is Info.
 */
export function sastSeverityFor(severity: RiskSeverity): SastSeverity {
  if (severity === 'high') return 'Critical';
  if (severity === 'warn') return 'Medium';
  return 'Info';
}

/**
 * Stable SHA-256 so GitLab can track the same finding across runs.
 * Path is part of the hash so a batch item does not collide with
 * another payload that has the same risk id.
 */
export function sastVulnerabilityId(
  name: string,
  file: string,
  description: string
): string {
  return createHash('sha256')
    .update(`${name}\0${file}\0${description}`)
    .digest('hex');
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function scannerBlock(version: string): SastScanner {
  return {
    id: SAST_SCANNER_ID,
    name: SAST_SCANNER_ID,
    url: SAST_SCANNER_URL,
    vendor: { name: SAST_SCANNER_ID },
    version,
  };
}

function vulnerabilityFromDetail(
  detail: RiskDetail,
  file: string
): SastVulnerability {
  const description = `${detail.id}: ${detail.reason}`;
  return {
    id: sastVulnerabilityId(detail.id, file, description),
    category: 'sast',
    name: detail.id,
    message: description,
    description,
    severity: sastSeverityFor(detail.severity),
    scanner: { id: SAST_SCANNER_ID, name: SAST_SCANNER_ID },
    location: { file, start_line: 1 },
    identifiers: [
      {
        type: 'tx-sim-risk_rule_id',
        name: detail.id,
        value: detail.id,
      },
    ],
  };
}

const UNKNOWN_DETAIL: RiskDetail = {
  id: 'unsupported_payload',
  severity: 'info',
  reason: UNKNOWN_COPY,
};

function vulnerabilitiesFromReport(
  report: JsonReport | null | undefined,
  file: string
): SastVulnerability[] {
  if (!report) return [vulnerabilityFromDetail(UNKNOWN_DETAIL, file)];
  return detailsFor(report).map((detail) =>
    vulnerabilityFromDetail(detail, file)
  );
}

function render(vulnerabilities: readonly SastVulnerability[]): string {
  const scanner = scannerBlock(readPackageVersion());
  const report: SastReport = {
    version: SAST_REPORT_VERSION,
    scan: {
      analyzer: scanner,
      scanner,
      type: 'sast',
      start_time: SAST_SCAN_TIME,
      end_time: SAST_SCAN_TIME,
      status: 'success',
    },
    vulnerabilities: [...vulnerabilities],
  };
  return `${JSON.stringify(report, null, 2)}\n`;
}

/**
 * GitLab SAST JSON for one decoded report. Each risk is a vulnerability
 * so the Security tab can list them; a clean report is an empty
 * `vulnerabilities` list; an unknown payload is one Info
 * `unsupported_payload`.
 */
export function formatSastReport(
  report: JsonReport | null | undefined
): string {
  return render(vulnerabilitiesFromReport(report, report?.type ?? 'unknown'));
}

/**
 * One vulnerability list for a batch. Location `file` is `payload 1`,
 * `payload 2`, … so GitLab can tell the inputs apart.
 */
export function formatSastBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const vulnerabilities = reports.flatMap((report, index) =>
    vulnerabilitiesFromReport(report, `payload ${index + 1}`)
  );
  return render(vulnerabilities);
}

/**
 * GitLab SAST JSON for `--diff`: only risks the candidate adds. A
 * no-change diff is an empty `vulnerabilities` list.
 */
export function formatSastDiff(diff: TxDiff): string {
  return render(
    describeRisks(diff.addedRisks).map((detail) =>
      vulnerabilityFromDetail(detail, 'diff')
    )
  );
}
