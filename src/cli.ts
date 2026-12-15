#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import {
  CLI_USAGE_LINES,
  explainFromArgv,
  failOnFromArgv,
  flagValue,
  hasFlag,
  ignoreFromArgv,
  isReservedArg,
  liveCallOptionsFromArgv,
  minSeverityFromArgv,
  onlyFromArgv,
  reportOptionsFromArgv,
  type LiveCallCliOptions,
} from './cliOptions';
import { liveCallRequestFromPayload, runLiveCall } from './evm/liveCall';
import { withLiveCall } from './liveCallReport';
import { classifyCliInput, isPayloadLike } from './payload';
import { formatPackageIdentity } from './packageInfo';
import { defaultReportSchemaPath } from './schema';
import {
  generateJsonReportFromAny,
  type JsonReport,
  type ReportOptions,
} from './report';
import { diffReports, formatTxDiff } from './diff';
import { withMinSeverity, withOnlyRisks, withoutRisks } from './ignoreRisks';
import { renderHtmlReport, renderHtmlTxDiff } from './html';
import { reportToSarif } from './sarif';
import {
  highestSeverity,
  explainRisk,
  listKnownRisks,
  severityAtLeast,
  type RiskSeverity,
} from './risks';
import {
  formatChainIdLine,
  formatDiffSummaryLine,
  formatFeeAnalysis,
  formatPlainTextReport,
  formatRiskList,
  formatSummaryLine,
} from './textReport';

function printUsage(stream: NodeJS.WritableStream = process.stderr): void {
  stream.write(`${CLI_USAGE_LINES.join('\n')}\n`);
}

async function readStdin(): Promise<string> {
  return await new Promise<string>((resolve) => {
    let buf = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (buf += chunk));
    process.stdin.on('end', () => resolve(buf.trim()));
  });
}

/** Exit status when a report meets the `--fail-on` level, so CI can gate on it. */
const FAIL_ON_EXIT_CODE = 2;

function exitCodeForReport(
  report: JsonReport | null | undefined,
  failOn: RiskSeverity | undefined
): number {
  if (failOn === undefined || !report) return 0;
  return severityAtLeast(report.severity, failOn) ? FAIL_ON_EXIT_CODE : 0;
}

/** For `--diff`: fail only when the candidate adds a risk at or above the level. */
function exitCodeForDiff(
  addedRisks: readonly string[],
  failOn: RiskSeverity | undefined
): number {
  if (failOn === undefined || addedRisks.length === 0) return 0;
  return severityAtLeast(highestSeverity(addedRisks), failOn)
    ? FAIL_ON_EXIT_CODE
    : 0;
}

function printReportSchema(): void {
  process.stdout.write(readFileSync(defaultReportSchemaPath(), 'utf8'));
}

function payloadFromToken(token: string): string {
  const classified = classifyCliInput(token);
  if (classified.kind === 'invalid-hex') {
    throw new Error('input is not valid hex');
  }
  if (classified.kind === 'hex' || classified.kind === 'base64') {
    return classified.value;
  }
  throw new Error(
    'input is not hex calldata, a raw transaction, or a Solana tx'
  );
}

function tryPayloadFromToken(token: string | null | undefined): string | null {
  const classified = classifyCliInput(token);
  if (classified.kind === 'invalid-hex') {
    throw new Error('input is not valid hex');
  }
  if (classified.kind === 'hex' || classified.kind === 'base64') {
    return classified.value;
  }
  return null;
}

/** Every `--data` value and positional payload, in argv order. */
function collectPayloads(argv: readonly string[]): string[] {
  const payloads: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--data' && argv[i + 1]) {
      payloads.push(payloadFromToken(argv[i + 1]!));
      i++;
      continue;
    }
    if (arg.startsWith('--data=')) {
      payloads.push(payloadFromToken(arg.slice('--data='.length)));
      continue;
    }
    if (isReservedArg(argv, i)) continue;
    const payload = tryPayloadFromToken(arg);
    if (payload) payloads.push(payload);
  }
  return payloads;
}

async function getHexFromArgsOrStdin(argv: string[]): Promise<string | null> {
  let dataArg: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--data' && argv[i + 1]) {
      dataArg = argv[i + 1];
      break;
    }
    if (arg.startsWith('--data=')) {
      dataArg = arg.slice('--data='.length);
      break;
    }
    if (isReservedArg(argv, i)) continue;
    const payload = tryPayloadFromToken(arg);
    if (payload) {
      dataArg = payload;
      break;
    }
  }

  if (dataArg != null) {
    return payloadFromToken(dataArg);
  }

  if (!process.stdin.isTTY) {
    const fromStdin = (await readStdin()).trim();
    return tryPayloadFromToken(fromStdin);
  }

  return null;
}

/**
 * Decode offline, then, only when `--rpc` was given, run one live
 * eth_call and attach its outcome. Without `--rpc` no request is made.
 */
async function buildReport(
  data: string,
  reportOptions: ReportOptions | undefined,
  live: LiveCallCliOptions | undefined,
  ignore: readonly string[] = [],
  only: readonly string[] = [],
  minSeverity: RiskSeverity = 'info'
): Promise<JsonReport | null> {
  const report = generateJsonReportFromAny(data, reportOptions);
  if (!report) return report;
  const trim = (r: JsonReport) =>
    withMinSeverity(withOnlyRisks(withoutRisks(r, ignore), only), minSeverity);
  if (!live) return trim(report);
  const request = liveCallRequestFromPayload(data, {
    to: live.to,
    from: reportOptions?.from,
    block: live.block,
  });
  const withLive = withLiveCall(report, await runLiveCall(live.rpcUrl, request));
  return trim(withLive);
}

function printLines(lines: readonly string[]): void {
  for (const line of lines) {
    console.log(line);
  }
}

async function main() {
  const argv = process.argv.slice(2);
  if (hasFlag(argv, ['--help', '-h'])) {
    printUsage(process.stdout);
    process.exit(0);
    return;
  }
  if (hasFlag(argv, ['--version', '-V'])) {
    console.log(formatPackageIdentity());
    process.exit(0);
    return;
  }
  if (hasFlag(argv, ['--schema'])) {
    printReportSchema();
    process.exit(0);
    return;
  }
  let explain: string | undefined;
  try {
    explain = explainFromArgv(argv);
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
    return;
  }
  if (explain !== undefined) {
    try {
      const risk = explainRisk(explain);
      if (hasFlag(argv, ['--json'])) console.log(JSON.stringify(risk, null, 2));
      else printLines([risk.id, `  severity: ${risk.severity}`, `  reason: ${risk.reason}`]);
    } catch (err) {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
    process.exit(process.exitCode ?? 0);
    return;
  }
  if (hasFlag(argv, ['--list-risks'])) {
    const risks = listKnownRisks();
    if (hasFlag(argv, ['--json'])) console.log(JSON.stringify(risks, null, 2));
    else printLines(formatRiskList(risks));
    process.exit(0);
    return;
  }
  let data: string | null;
  try {
    data = await getHexFromArgsOrStdin(argv);
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
    return;
  }
  const wantJson = hasFlag(argv, ['--json']);
  const wantHtml = hasFlag(argv, ['--html']);
  const wantSarif = hasFlag(argv, ['--sarif']);
  const wantSummary = hasFlag(argv, ['--summary']);
  const wantDiff = hasFlag(argv, ['--diff']);
  const wantFees = hasFlag(argv, ['--fees']);
  const wantChainId = hasFlag(argv, ['--chainId', '--chainid']);
  const sarifUri = flagValue(argv, ['--sarif-uri']);

  let reportOptions: ReportOptions | undefined;
  let failOn: RiskSeverity | undefined;
  let ignore: string[] = [];
  let only: string[] = [];
  let minSeverity: RiskSeverity | undefined;
  let liveOptions: LiveCallCliOptions | undefined;
  try {
    failOn = failOnFromArgv(argv);
    ignore = ignoreFromArgv(argv);
    only = onlyFromArgv(argv);
    minSeverity = minSeverityFromArgv(argv);
    reportOptions = reportOptionsFromArgv(argv);
    liveOptions = liveCallOptionsFromArgv(argv);
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
    return;
  }

  if (wantDiff) {
    let payloads: string[];
    try {
      payloads = collectPayloads(argv);
    } catch (err) {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
      return;
    }
    if (payloads.length !== 2) {
      console.error('Error: --diff needs two payloads (baseline then candidate)');
      process.exit(1);
      return;
    }
    try {
      const baseline = await buildReport(payloads[0]!, reportOptions, liveOptions, ignore, only, minSeverity);
      const candidate = await buildReport(payloads[1]!, reportOptions, liveOptions, ignore, only, minSeverity);
      const diff = diffReports(baseline, candidate);
      if (wantHtml) {
        process.stdout.write(renderHtmlTxDiff(diff));
        process.exit(exitCodeForDiff(diff.addedRisks, failOn));
        return;
      }
      if (wantSarif) {
        if (!candidate) {
          console.error('Error: no supported call found; cannot build a SARIF report.');
          process.exit(1);
          return;
        }
        console.log(
          JSON.stringify(
            reportToSarif(candidate, {
              uri: sarifUri,
              onlyRiskIds: diff.addedRisks,
            }),
            null,
            2
          )
        );
        process.exit(exitCodeForDiff(diff.addedRisks, failOn));
        return;
      }
      if (wantJson) {
        console.log(JSON.stringify(diff, null, 2));
        process.exit(exitCodeForDiff(diff.addedRisks, failOn));
        return;
      }
      if (wantSummary) {
        console.log(formatDiffSummaryLine(diff.addedRisks));
        process.exit(exitCodeForDiff(diff.addedRisks, failOn));
        return;
      }
      printLines(formatTxDiff(diff));
      process.exit(exitCodeForDiff(diff.addedRisks, failOn));
      return;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unknown error during analysis';
      console.error(`Error: ${message}`);
      process.exit(1);
      return;
    }
  }

  if (!isPayloadLike(data)) {
    printUsage();
    process.exit(1);
    return;
  }

  try {
    if (wantFees) {
      printLines(formatFeeAnalysis(data, wantChainId));
      process.exit(0);
      return;
    }

    if (wantHtml) {
      const report = await buildReport(data, reportOptions, liveOptions, ignore, only, minSeverity);
      if (!report) {
        console.error('Error: no supported call found; cannot build an HTML report.');
        process.exit(1);
        return;
      }
      process.stdout.write(renderHtmlReport(report));
      process.exit(exitCodeForReport(report, failOn));
      return;
    }

    if (wantSarif) {
      const report = await buildReport(data, reportOptions, liveOptions, ignore, only, minSeverity);
      if (!report) {
        console.error('Error: no supported call found; cannot build a SARIF report.');
        process.exit(1);
        return;
      }
      console.log(JSON.stringify(reportToSarif(report, { uri: sarifUri }), null, 2));
      process.exit(exitCodeForReport(report, failOn));
      return;
    }

    if (wantJson) {
      const report = await buildReport(data, reportOptions, liveOptions, ignore, only, minSeverity);
      if (report) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(JSON.stringify({ type: 'unknown', risks: [], payload: {} }, null, 2));
      }
      process.exit(exitCodeForReport(report, failOn));
      return;
    }

    if (wantSummary) {
      const report = await buildReport(data, reportOptions, liveOptions, ignore, only, minSeverity);
      console.log(formatSummaryLine(report));
      process.exit(exitCodeForReport(report, failOn));
      return;
    }

    if (wantChainId) {
      console.log(formatChainIdLine(data));
    }

    const report = await buildReport(data, reportOptions, liveOptions, ignore, only, minSeverity);
    if (report) {
      printLines(formatPlainTextReport(report));
    } else {
      console.log('Unsupported or unknown transaction data for current decoders.');
    }
    process.exit(exitCodeForReport(report, failOn));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unknown error during analysis';
    console.error(`Error: ${message}`);
    process.exit(1);
  }
}

main();
