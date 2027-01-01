#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs';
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
  outputPathFromArgv,
  rejectUnknownReport,
  reportOptionsFromArgv,
  type LiveCallCliOptions,
} from './cliOptions';
import {
  formatGithubAnnotations,
  formatGithubDiffAnnotations,
} from './github';
import { stringifyJsonl } from './jsonl';
import {
  formatCheckstyleBatch,
  formatCheckstyleDiff,
  formatCheckstyleReport,
} from './checkstyle';
import {
  formatCodeQualityBatch,
  formatCodeQualityDiff,
  formatCodeQualityReport,
} from './codeQuality';
import {
  formatGccBatch,
  formatGccDiff,
  formatGccReport,
} from './gcc';
import {
  formatTeamcityBatch,
  formatTeamcityDiff,
  formatTeamcityReport,
} from './teamcity';
import {
  formatTapBatch,
  formatTapDiff,
  formatTapReport,
} from './tap';
import {
  formatAzureBatch,
  formatAzureDiff,
  formatAzureReport,
} from './azure';
import {
  formatRdjsonBatch,
  formatRdjsonDiff,
  formatRdjsonReport,
} from './rdjson';
import {
  formatSonarBatch,
  formatSonarDiff,
  formatSonarReport,
} from './sonar';
import {
  formatMsbuildBatch,
  formatMsbuildDiff,
  formatMsbuildReport,
} from './msbuild';
import {
  formatSastBatch,
  formatSastDiff,
  formatSastReport,
} from './sast';
import {
  formatBitbucketBatch,
  formatBitbucketDiff,
  formatBitbucketReport,
} from './bitbucket';
import {
  formatCsvBatch,
  formatCsvDiff,
  formatCsvReport,
} from './csv';
import {
  formatJunitBatch,
  formatJunitDiff,
  formatJunitReport,
} from './junit';
import {
  formatMarkdownBatch,
  formatMarkdownDiff,
  formatMarkdownReport,
} from './markdown';
import { readBatchFile, readPayloadFile } from './payloadFile';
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
import { renderHtmlBatch, renderHtmlReport, renderHtmlTxDiff } from './html';
import { reportToSarif, reportsToSarif } from './sarif';
import {
  highestSeverity,
  explainRisk,
  listKnownRisks,
  severityAtLeast,
  type RiskSeverity,
} from './risks';
import {
  formatChainIdLine,
  formatBatchSummaryLines,
  formatBatchText,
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

/**
 * Exit status when a report meets the `--fail-on` level, or when there is no
 * report to judge, so CI can gate on it.
 */
const FAIL_ON_EXIT_CODE = 2;

/** True for a raw tx or a signed message that nobody could decode. */
function nothingChecked(report: JsonReport): boolean {
  if (report.type !== 'typed_data') return report.type === 'unknown_call';
  const { kind, safeTx } = report.payload;
  if (safeTx?.type === 'safe_exec') {
    return safeTx.payload.data !== '0x' && safeTx.payload.innerReport === null;
  }
  return kind === 'unknown';
}

function exitCodeForReport(
  report: JsonReport | null | undefined,
  failOn: RiskSeverity | undefined
): number {
  if (failOn === undefined) return 0;
  // Nothing was checked, so this is not a pass.
  if (!report || nothingChecked(report)) return FAIL_ON_EXIT_CODE;
  return severityAtLeast(report.severity, failOn) ? FAIL_ON_EXIT_CODE : 0;
}

/**
 * For `--diff`: fail when the candidate adds a risk at or above the level, or
 * when the candidate could not be decoded at all.
 */
function exitCodeForDiff(
  candidate: JsonReport | null,
  addedRisks: readonly string[],
  failOn: RiskSeverity | undefined
): number {
  if (failOn === undefined) return 0;
  if (!candidate || nothingChecked(candidate)) return FAIL_ON_EXIT_CODE;
  if (addedRisks.length === 0) return 0;
  return severityAtLeast(highestSeverity(addedRisks), failOn)
    ? FAIL_ON_EXIT_CODE
    : 0;
}

/** For a batch: fail when any report is at or above the level. */
function exitCodeForReports(
  reports: readonly (JsonReport | null | undefined)[],
  failOn: RiskSeverity | undefined
): number {
  if (failOn === undefined) return 0;
  for (const report of reports) {
    if (exitCodeForReport(report, failOn) === FAIL_ON_EXIT_CODE) {
      return FAIL_ON_EXIT_CODE;
    }
  }
  return 0;
}

const UNKNOWN_JSON = { type: 'unknown', risks: [] as string[], payload: {} };

/** `--name value` or `--name=value` for a file path; undefined if this arg is not that flag. */
function takePathFlag(
  argv: readonly string[],
  index: number,
  name: string
): { path: string; nextIndex: number } | undefined {
  const arg = argv[index];
  if (arg == null) return undefined;
  if (arg === name) {
    const value = argv[index + 1];
    if (value === undefined || value.trim() === '' || value.startsWith('--')) {
      throw new Error(`${name} needs a file path`);
    }
    return { path: value, nextIndex: index + 1 };
  }
  if (arg.startsWith(`${name}=`)) {
    const path = arg.slice(name.length + 1);
    if (path.trim() === '') {
      throw new Error(`${name} needs a file path`);
    }
    return { path, nextIndex: index };
  }
  return undefined;
}

function readReportSchema(): string {
  return readFileSync(defaultReportSchemaPath(), 'utf8');
}

function payloadFromToken(token: string): string {
  const classified = classifyCliInput(token);
  if (classified.kind === 'invalid-hex') {
    throw new Error('input is not valid hex');
  }
  if (
    classified.kind === 'hex' ||
    classified.kind === 'base64' ||
    classified.kind === 'typed-data'
  ) {
    return classified.value;
  }
  throw new Error(
    'input is not hex calldata, a raw transaction, a Solana tx, or typed data'
  );
}

function tryPayloadFromToken(token: string | null | undefined): string | null {
  const classified = classifyCliInput(token);
  if (classified.kind === 'invalid-hex') {
    throw new Error('input is not valid hex');
  }
  if (
    classified.kind === 'hex' ||
    classified.kind === 'base64' ||
    classified.kind === 'typed-data'
  ) {
    return classified.value;
  }
  return null;
}

/**
 * Every `--data` value, `--input-file` payload, `--batch-file` entry, and
 * positional payload, in argv order. `--diff` uses this list as baseline
 * then candidate. Two or more payloads without `--diff` become a batch.
 */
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
    const inputFile = takePathFlag(argv, i, '--input-file');
    if (inputFile) {
      payloads.push(readPayloadFile(inputFile.path));
      i = inputFile.nextIndex;
      continue;
    }
    const batchFile = takePathFlag(argv, i, '--batch-file');
    if (batchFile) {
      payloads.push(...readBatchFile(batchFile.path));
      i = batchFile.nextIndex;
      continue;
    }
    if (isReservedArg(argv, i)) continue;
    const payload = tryPayloadFromToken(arg);
    if (payload) payloads.push(payload);
  }
  return payloads;
}

async function payloadsFromArgsOrStdin(argv: string[]): Promise<string[]> {
  const payloads = collectPayloads(argv);
  if (payloads.length > 0) return payloads;

  if (!process.stdin.isTTY) {
    const fromStdin = (await readStdin()).trim();
    const payload = tryPayloadFromToken(fromStdin);
    if (payload) return [payload];
  }

  return [];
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

  let outputPath: string | undefined;
  try {
    outputPath = outputPathFromArgv(argv);
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
    return;
  }

  const quiet = hasFlag(argv, ['--quiet']);
  const strict = hasFlag(argv, ['--strict']);
  const wantJsonl = hasFlag(argv, ['--jsonl']);
  const wantGithub = hasFlag(argv, ['--github']);
  const wantMarkdown = hasFlag(argv, ['--markdown']);
  const wantJunit = hasFlag(argv, ['--junit']);
  const wantCsv = hasFlag(argv, ['--csv']);
  const wantCheckstyle = hasFlag(argv, ['--checkstyle']);
  const wantCodeQuality = hasFlag(argv, ['--code-quality']);
  const wantGcc = hasFlag(argv, ['--gcc']);
  const wantTeamcity = hasFlag(argv, ['--teamcity']);
  const wantTap = hasFlag(argv, ['--tap']);
  const wantAzure = hasFlag(argv, ['--azure']);
  const wantRdjson = hasFlag(argv, ['--rdjson']);
  const wantSonar = hasFlag(argv, ['--sonar']);
  const wantMsbuild = hasFlag(argv, ['--msbuild']);
  const wantSast = hasFlag(argv, ['--sast']);
  const wantBitbucket = hasFlag(argv, ['--bitbucket']);
  const chunks: string[] = [];
  const emit = (text: string): void => {
    chunks.push(text);
    if (!quiet) process.stdout.write(text);
  };
  const printLines = (lines: readonly string[]): void => {
    emit(lines.map((line) => `${line}\n`).join(''));
  };
  const printJson = (value: unknown): void => {
    emit(wantJsonl ? stringifyJsonl(value) : `${JSON.stringify(value, null, 2)}\n`);
  };
  const emitGithub = (lines: readonly string[]): void => {
    if (!wantGithub || lines.length === 0) return;
    process.stderr.write(lines.map((line) => `${line}\n`).join(''));
  };
  const finish = (code: number): void => {
    if (outputPath !== undefined) {
      try {
        writeFileSync(outputPath, chunks.join(''));
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        console.error(`Error: Cannot write output file "${outputPath}": ${reason}`);
        process.exit(1);
        return;
      }
    }
    process.exit(code);
  };

  if (hasFlag(argv, ['--schema'])) {
    emit(readReportSchema());
    finish(0);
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
      if (hasFlag(argv, ['--json']) || wantJsonl) printJson(risk);
      else printLines([risk.id, `  severity: ${risk.severity}`, `  reason: ${risk.reason}`]);
    } catch (err) {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
      return;
    }
    finish(0);
    return;
  }
  if (hasFlag(argv, ['--list-risks'])) {
    const risks = listKnownRisks();
    if (hasFlag(argv, ['--json']) || wantJsonl) printJson(risks);
    else printLines(formatRiskList(risks));
    finish(0);
    return;
  }
  let payloads: string[];
  try {
    payloads = await payloadsFromArgsOrStdin(argv);
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
    return;
  }
  const wantJson = hasFlag(argv, ['--json']) || wantJsonl;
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
    if (payloads.length !== 2) {
      console.error('Error: --diff needs two payloads (baseline then candidate)');
      process.exit(1);
      return;
    }
    try {
      const baseline = await buildReport(payloads[0]!, reportOptions, liveOptions, ignore, only, minSeverity);
      const candidate = await buildReport(payloads[1]!, reportOptions, liveOptions, ignore, only, minSeverity);
      if (strict) {
        rejectUnknownReport(baseline, 'baseline');
        rejectUnknownReport(candidate, 'candidate');
      }
      const diff = diffReports(baseline, candidate);
      emitGithub(formatGithubDiffAnnotations(candidate, diff.addedRisks));
      if (wantHtml) {
        emit(renderHtmlTxDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantSarif) {
        if (!candidate) {
          console.error('Error: no supported call found; cannot build a SARIF report.');
          process.exit(1);
          return;
        }
        printJson(
          reportToSarif(candidate, {
            uri: sarifUri,
            onlyRiskIds: diff.addedRisks,
          })
        );
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantBitbucket) {
        emit(formatBitbucketDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantSast) {
        emit(formatSastDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantMsbuild) {
        emit(formatMsbuildDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantSonar) {
        emit(formatSonarDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantRdjson) {
        emit(formatRdjsonDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantAzure) {
        emit(formatAzureDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantTap) {
        emit(formatTapDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantTeamcity) {
        emit(formatTeamcityDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantGcc) {
        emit(formatGccDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantCodeQuality) {
        emit(formatCodeQualityDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantCheckstyle) {
        emit(formatCheckstyleDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantJunit) {
        emit(formatJunitDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantCsv) {
        emit(formatCsvDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantMarkdown) {
        emit(formatMarkdownDiff(diff));
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantJson) {
        printJson(diff);
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      if (wantSummary) {
        printLines([formatDiffSummaryLine(diff.addedRisks)]);
        finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
        return;
      }
      printLines(formatTxDiff(diff));
      finish(exitCodeForDiff(candidate, diff.addedRisks, failOn));
      return;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unknown error during analysis';
      console.error(`Error: ${message}`);
      process.exit(1);
      return;
    }
  }

  if (payloads.length > 1) {
    if (wantFees) {
      console.error('Error: --fees needs a single payload');
      process.exit(1);
      return;
    }
    try {
      const reports: Array<JsonReport | null> = [];
      for (const payload of payloads) {
        reports.push(
          await buildReport(
            payload,
            reportOptions,
            liveOptions,
            ignore,
            only,
            minSeverity
          )
        );
      }
      if (strict) {
        reports.forEach((report, index) => {
          rejectUnknownReport(report, `payload ${index + 1}`);
        });
      }
      reports.forEach((report, index) => {
        emitGithub(formatGithubAnnotations(report, `payload ${index + 1}`));
      });
      const exit = exitCodeForReports(reports, failOn);
      if (wantHtml) {
        emit(renderHtmlBatch(reports));
        finish(exit);
        return;
      }
      if (wantSarif) {
        const decoded = reports.filter((r): r is JsonReport => r != null);
        if (decoded.length === 0) {
          console.error('Error: no supported call found; cannot build a SARIF report.');
          process.exit(1);
          return;
        }
        printJson(reportsToSarif(decoded, { uri: sarifUri }));
        finish(exit);
        return;
      }
      if (wantBitbucket) {
        emit(formatBitbucketBatch(reports));
        finish(exit);
        return;
      }
      if (wantSast) {
        emit(formatSastBatch(reports));
        finish(exit);
        return;
      }
      if (wantMsbuild) {
        emit(formatMsbuildBatch(reports));
        finish(exit);
        return;
      }
      if (wantSonar) {
        emit(formatSonarBatch(reports));
        finish(exit);
        return;
      }
      if (wantRdjson) {
        emit(formatRdjsonBatch(reports));
        finish(exit);
        return;
      }
      if (wantAzure) {
        emit(formatAzureBatch(reports));
        finish(exit);
        return;
      }
      if (wantTap) {
        emit(formatTapBatch(reports));
        finish(exit);
        return;
      }
      if (wantTeamcity) {
        emit(formatTeamcityBatch(reports));
        finish(exit);
        return;
      }
      if (wantGcc) {
        emit(formatGccBatch(reports));
        finish(exit);
        return;
      }
      if (wantCodeQuality) {
        emit(formatCodeQualityBatch(reports));
        finish(exit);
        return;
      }
      if (wantCheckstyle) {
        emit(formatCheckstyleBatch(reports));
        finish(exit);
        return;
      }
      if (wantJunit) {
        emit(formatJunitBatch(reports));
        finish(exit);
        return;
      }
      if (wantCsv) {
        emit(formatCsvBatch(reports));
        finish(exit);
        return;
      }
      if (wantMarkdown) {
        emit(formatMarkdownBatch(reports));
        finish(exit);
        return;
      }
      if (wantJson) {
        printJson(reports.map((r) => r ?? UNKNOWN_JSON));
        finish(exit);
        return;
      }
      if (wantSummary) {
        printLines(formatBatchSummaryLines(reports));
        finish(exit);
        return;
      }
      printLines(formatBatchText(reports));
      finish(exit);
      return;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unknown error during analysis';
      console.error(`Error: ${message}`);
      process.exit(1);
      return;
    }
  }

  const data = payloads[0];
  if (!isPayloadLike(data)) {
    printUsage();
    process.exit(1);
    return;
  }

  try {
    if (wantFees) {
      printLines(formatFeeAnalysis(data, wantChainId));
      finish(0);
      return;
    }

    const report = await buildReport(
      data,
      reportOptions,
      liveOptions,
      ignore,
      only,
      minSeverity
    );
    if (strict) rejectUnknownReport(report);
    emitGithub(formatGithubAnnotations(report));

    if (wantHtml) {
      if (!report) {
        console.error('Error: no supported call found; cannot build an HTML report.');
        process.exit(1);
        return;
      }
      emit(renderHtmlReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantSarif) {
      if (!report) {
        console.error('Error: no supported call found; cannot build a SARIF report.');
        process.exit(1);
        return;
      }
      printJson(reportToSarif(report, { uri: sarifUri }));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantBitbucket) {
      emit(formatBitbucketReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantSast) {
      emit(formatSastReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantMsbuild) {
      emit(formatMsbuildReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantSonar) {
      emit(formatSonarReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantRdjson) {
      emit(formatRdjsonReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantAzure) {
      emit(formatAzureReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantTap) {
      emit(formatTapReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantTeamcity) {
      emit(formatTeamcityReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantGcc) {
      emit(formatGccReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantCodeQuality) {
      emit(formatCodeQualityReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantCheckstyle) {
      emit(formatCheckstyleReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantJunit) {
      emit(formatJunitReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantCsv) {
      emit(formatCsvReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantMarkdown) {
      emit(formatMarkdownReport(report));
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantJson) {
      if (report) {
        printJson(report);
      } else {
        printJson(UNKNOWN_JSON);
      }
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantSummary) {
      printLines([formatSummaryLine(report)]);
      finish(exitCodeForReport(report, failOn));
      return;
    }

    if (wantChainId) {
      printLines([formatChainIdLine(data)]);
    }

    if (report) {
      printLines(formatPlainTextReport(report));
    } else {
      printLines(['Unsupported or unknown transaction data for current decoders.']);
    }
    finish(exitCodeForReport(report, failOn));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unknown error during analysis';
    console.error(`Error: ${message}`);
    process.exit(1);
  }
}

main();
