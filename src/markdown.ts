import type { TxDiff } from './diff';
import type { JsonReport } from './report';
import {
  describeRisks,
  highestSeverity,
  type RiskDetail,
  type RiskSeverity,
} from './risks';

/** Same unknown-payload copy the CLI and HTML reports use. */
const UNKNOWN_COPY =
  'Unsupported or unknown transaction data for current decoders.';

/**
 * Escape a Markdown table cell so a pipe, backslash, or newline in a
 * reason cannot break the row, and so a `<` cannot be read as HTML.
 */
export function escapeMarkdownCell(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function mdCode(value: string): string {
  return `\`${value.replace(/`/g, "'")}\``;
}

function formatSeverity(severity: RiskSeverity): string {
  return severity === 'high' ? '**high**' : severity;
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function riskTable(details: readonly RiskDetail[]): string[] {
  if (details.length === 0) return ['No findings.'];
  const rows = details.map(
    (detail) =>
      `| ${escapeMarkdownCell(detail.severity)} | ${mdCode(escapeMarkdownCell(detail.id))} | ${escapeMarkdownCell(detail.reason)} |`
  );
  return ['| Severity | Id | Reason |', '| --- | --- | --- |', ...rows];
}

function bulletList(items: readonly string[]): string[] {
  if (items.length === 0) return ['None.'];
  return items.map((item) => `- ${item}`);
}

function joinDoc(lines: readonly string[]): string {
  return `${lines.join('\n')}\n`;
}

function reportBody(report: JsonReport): string[] {
  const details = detailsFor(report);
  return [
    `- Type: ${mdCode(report.type)}`,
    `- Severity: ${formatSeverity(report.severity)}`,
    `- Risks: ${details.length}`,
    '',
    ...riskTable(details),
  ];
}

/**
 * Markdown findings page for one decoded report. A clean report says
 * "No findings." instead of an empty table, so a job summary stays readable.
 */
export function formatMarkdownReport(
  report: JsonReport | null | undefined,
  title = 'tx-sim-risk'
): string {
  if (!report) {
    return joinDoc([
      `# ${title}`,
      '',
      `- Type: ${mdCode('unknown')}`,
      '- Severity: info',
      '- Risks: 0',
      '',
      UNKNOWN_COPY,
    ]);
  }
  return joinDoc([`# ${title}`, '', ...reportBody(report)]);
}

/**
 * Numbered Markdown sections for a batch. Unknown payloads still get a
 * heading so the section count matches the input list.
 */
export function formatMarkdownBatch(
  reports: readonly (JsonReport | null | undefined)[],
  title = 'tx-sim-risk batch'
): string {
  const allRisks = reports.flatMap((report) => report?.risks ?? []);
  const n = reports.length;
  const reportNoun = n === 1 ? 'report' : 'reports';
  const sections = reports.flatMap((report, index) => {
    const heading = report
      ? `## ${index + 1}. ${report.type}`
      : `## ${index + 1}. unknown`;
    const body = report ? reportBody(report) : [UNKNOWN_COPY];
    return index === 0 ? [heading, '', ...body] : ['', heading, '', ...body];
  });
  return joinDoc([
    `# ${title}`,
    '',
    `- Reports: ${n} ${reportNoun}`,
    `- Worst: ${formatSeverity(highestSeverity(allRisks))}`,
    `- Risks: ${allRisks.length}`,
    '',
    ...sections,
  ]);
}

/**
 * Markdown for `--diff`: added risks as a table (with reasons), then
 * removed risks, address hits, and amount changes.
 */
export function formatMarkdownDiff(
  diff: TxDiff,
  title = 'tx-sim-risk diff'
): string {
  const addedDetails = describeRisks(diff.addedRisks);
  const removedDetails = describeRisks(diff.removedRisks);
  const amountLines =
    diff.amountChanges.length === 0
      ? ['None.']
      : [
          '| Field | Before | After |',
          '| --- | --- | --- |',
          ...diff.amountChanges.map(
            (change) =>
              `| ${escapeMarkdownCell(change.field)} | ${escapeMarkdownCell(change.before ?? 'n/a')} | ${escapeMarkdownCell(change.after ?? 'n/a')} |`
          ),
        ];
  const fromType = diff.baseline.type ?? 'unknown';
  const toType = diff.candidate.type ?? 'unknown';
  const fromSev = diff.baseline.severity ?? 'n/a';
  const toSev = diff.candidate.severity ?? 'n/a';
  const toSevMd =
    toSev === 'high' ? '**high**' : toSev;
  return joinDoc([
    `# ${title}`,
    '',
    `- Type: ${mdCode(fromType)} -> ${mdCode(toType)}`,
    `- Severity: ${fromSev} -> ${toSevMd}`,
    `- Added risks: ${diff.addedRisks.length}`,
    '',
    '## Added risks',
    '',
    ...riskTable(addedDetails),
    '',
    '## Removed risks',
    '',
    ...riskTable(removedDetails),
    '',
    '## Added addresses',
    '',
    ...bulletList(
      diff.addedAddresses.map((hit) => `${hit.role} ${mdCode(hit.address)}`)
    ),
    '',
    '## Removed addresses',
    '',
    ...bulletList(
      diff.removedAddresses.map((hit) => `${hit.role} ${mdCode(hit.address)}`)
    ),
    '',
    '## Amount changes',
    '',
    ...amountLines,
  ]);
}
