import type { TxDiff } from './diff';
import type { JsonReport } from './report';
import { describeRisks, type RiskDetail } from './risks';

/** Same unknown-payload copy the CLI and Markdown reports use. */
const UNKNOWN_COPY =
  'Unsupported or unknown transaction data for current decoders.';

/**
 * Escape XML element text and attribute values so a reason cannot close a
 * tag or smuggle a second attribute.
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function detailsFor(report: JsonReport): RiskDetail[] {
  if (report.riskDetails && report.riskDetails.length > 0) {
    return report.riskDetails;
  }
  return describeRisks(report.risks);
}

function attr(name: string, value: string | number): string {
  return `${name}="${escapeXml(String(value))}"`;
}

function classnameFor(name: string): string {
  return `tx-sim-risk.${name.replace(/\s+/g, '-')}`;
}

type Suite = {
  name: string;
  tests: number;
  failures: number;
  skipped: number;
  cases: string[];
};

function passCase(name: string, classname: string): string {
  return `    <testcase ${attr('name', name)} ${attr('classname', classname)}/>`;
}

function failCase(detail: RiskDetail, classname: string): string {
  return [
    `    <testcase ${attr('name', detail.id)} ${attr('classname', classname)}>`,
    `      <failure ${attr('message', detail.id)} ${attr('type', detail.severity)}>${escapeXml(detail.reason)}</failure>`,
    '    </testcase>',
  ].join('\n');
}

function skipCase(name: string, classname: string, message: string): string {
  return [
    `    <testcase ${attr('name', name)} ${attr('classname', classname)}>`,
    `      <skipped ${attr('message', message)}/>`,
    '    </testcase>',
  ].join('\n');
}

function suiteFromReport(
  report: JsonReport | null | undefined,
  name: string
): Suite {
  const classname = classnameFor(name);
  if (!report) {
    return {
      name,
      tests: 1,
      failures: 0,
      skipped: 1,
      cases: [skipCase('unsupported_payload', classname, UNKNOWN_COPY)],
    };
  }
  const details = detailsFor(report);
  if (details.length === 0) {
    return {
      name,
      tests: 1,
      failures: 0,
      skipped: 0,
      cases: [passCase('no_risks', classname)],
    };
  }
  return {
    name,
    tests: details.length,
    failures: details.length,
    skipped: 0,
    cases: details.map((detail) => failCase(detail, classname)),
  };
}

function renderSuites(
  suites: readonly Suite[],
  suitesName = 'tx-sim-risk'
): string {
  const tests = suites.reduce((n, suite) => n + suite.tests, 0);
  const failures = suites.reduce((n, suite) => n + suite.failures, 0);
  const skipped = suites.reduce((n, suite) => n + suite.skipped, 0);
  const body = suites.map((suite) =>
    [
      `  <testsuite ${attr('name', suite.name)} ${attr('tests', suite.tests)} ${attr('failures', suite.failures)} ${attr('skipped', suite.skipped)} ${attr('errors', 0)}>`,
      ...suite.cases,
      '  </testsuite>',
    ].join('\n')
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites ${attr('name', suitesName)} ${attr('tests', tests)} ${attr('failures', failures)} ${attr('skipped', skipped)} ${attr('errors', 0)}>`,
    ...body,
    '</testsuites>',
    '',
  ].join('\n');
}

/**
 * JUnit XML for one decoded report. Each risk is a failed testcase so a
 * CI reporter can list them; a clean report is one passing `no_risks`
 * case; an unknown payload is one skipped `unsupported_payload` case.
 */
export function formatJunitReport(
  report: JsonReport | null | undefined
): string {
  return renderSuites([suiteFromReport(report, report?.type ?? 'unknown')]);
}

/**
 * One testsuite per payload in a batch (`payload 1`, `payload 2`, …).
 */
export function formatJunitBatch(
  reports: readonly (JsonReport | null | undefined)[]
): string {
  const suites = reports.map((report, index) =>
    suiteFromReport(report, `payload ${index + 1}`)
  );
  return renderSuites(suites, 'tx-sim-risk batch');
}

/**
 * JUnit XML for `--diff`: only risks the candidate adds are failures.
 * A no-change diff is one passing `no_new_risks` case.
 */
export function formatJunitDiff(diff: TxDiff): string {
  const classname = classnameFor('diff');
  if (diff.addedRisks.length === 0) {
    return renderSuites(
      [
        {
          name: 'diff',
          tests: 1,
          failures: 0,
          skipped: 0,
          cases: [passCase('no_new_risks', classname)],
        },
      ],
      'tx-sim-risk diff'
    );
  }
  const details = describeRisks(diff.addedRisks);
  return renderSuites(
    [
      {
        name: 'diff',
        tests: details.length,
        failures: details.length,
        skipped: 0,
        cases: details.map((detail) => failCase(detail, classname)),
      },
    ],
    'tx-sim-risk diff'
  );
}
