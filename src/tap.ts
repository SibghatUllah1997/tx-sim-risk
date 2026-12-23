import type { TxDiff } from './diff';
import type { JsonReport } from './report';
import { describeRisks, type RiskDetail } from './risks';

/** Same unknown-payload copy the CLI and other reports use. */
const UNKNOWN_COPY =
  'Unsupported or unknown transaction data for current decoders.';

const UNKNOWN_DETAIL: RiskDetail = {
  id: 'unsupported_payload',
  severity: 'info',
  reason: UNKNOWN_COPY,
};

type TapPoint = {
  ok: boolean;
  description: string;
  skip?: boolean;
  detail?: RiskDetail;
};

/**
 * Keep a TAP description on one line and drop `#`, so a reason or id
 * cannot start a SKIP/TODO directive or split the point.
 */
export function escapeTapDescription(value: string): string {
  return value.replace(/\r\n|\r|\n/g, ' ').replace(/#/g, '_');
}

/**
 * Double-quoted YAML so a reason cannot close the diagnostic block or
 * smuggle a second key. Newlines collapse to a space; backslash and
 * quote are escaped.
 */
export function escapeTapYaml(value: string): string {
  return value
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function yamlBlock(detail: RiskDetail): string {
  return [
    '  ---',
    `  severity: ${detail.severity}`,
    `  message: "${escapeTapYaml(detail.reason)}"`,
    '  ...',
  ].join('\n');
}

function pointLine(index: number, point: TapPoint): string {
  const status = point.ok ? 'ok' : 'not ok';
  const description = escapeTapDescription(point.description);
  const directive = point.skip ? ' # SKIP' : '';
  const head = `${status} ${index} - ${description}${directive}`;
  if (!point.detail) return head;
  return `${head}\n${yamlBlock(point.detail)}`;
}

function pointsFromReport(
  report: JsonReport | null | undefined,
  prefix?: string
): TapPoint[] {
  const label = (name: string) => (prefix ? `${prefix}: ${name}` : name);
  if (!report) {
    return [
      {
        ok: true,
        skip: true,
        description: label('unsupported_payload'),
        detail: UNKNOWN_DETAIL,
      },
    ];
  }
  const details = detailsFor(report);
  if (details.length === 0) {
    return [{ ok: true, description: label('no_risks') }];
  }
  return details.map((detail) => ({
    ok: false,
    description: label(detail.id),
    detail,
  }));
}

function render(points: readonly TapPoint[]): string {
  const body = points.map((point, index) => pointLine(index + 1, point));
  return ['TAP version 13', `1..${points.length}`, ...body, ''].join('\n');
}

/**
 * TAP 13 for one decoded report. Each risk is a failed point so a TAP
 * consumer can list them; a clean report is one passing `no_risks`
 * point; an unknown payload is one skipped `unsupported_payload`.
 */
export function formatTapReport(
  report: JsonReport | null | undefined
): string {
  return render(pointsFromReport(report));
}

/**
 * One TAP stream for a batch. Descriptions are `payload N: id` so a
 * consumer can tell the inputs apart.
 */
export function formatTapBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const points = reports.flatMap((report, index) =>
    pointsFromReport(report, `payload ${index + 1}`)
  );
  return render(points);
}

/**
 * TAP 13 for `--diff`: only risks the candidate adds are failures. A
 * no-change diff is one passing `no_new_risks` point.
 */
export function formatTapDiff(diff: TxDiff): string {
  if (diff.addedRisks.length === 0) {
    return render([{ ok: true, description: 'no_new_risks' }]);
  }
  return render(
    describeRisks(diff.addedRisks).map((detail) => ({
      ok: false,
      description: detail.id,
      detail,
    }))
  );
}
