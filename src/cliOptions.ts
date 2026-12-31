import { readFileSync } from 'node:fs';
import { loadAddressLists } from './config';
import { parseIgnoreFile, parseIgnoreList, parseOnlyList } from './ignoreRisks';
import type { JsonReport, ReportOptions } from './report';
import { parseSeverity, type RiskSeverity } from './risks';
import {
  parseLiveCallBlock,
  parseRpcUrl,
  type LiveCallInputOptions,
} from './evm/liveCall';

/** Help text printed by `--help` (stdout) and by a missing-payload error (stderr). */
export const CLI_USAGE_LINES = [
  'Usage: tx-sim-risk <hexData | solanaTx | typedData> | --data <payload> [options]',
  '       tx-sim-risk --input-file <path> [options]',
  '       tx-sim-risk --batch-file <path> [options]',
  '       tx-sim-risk --diff <baseline> <candidate> [options]',
  '       tx-sim-risk --schema',
  '       tx-sim-risk --list-risks [--json]',
  '       tx-sim-risk --explain <risk-id> [--json]',
  '       tx-sim-risk --version',
  '       tx-sim-risk --help',
  '',
  'Options:',
  '  --data <payload>   Hex calldata, raw EVM tx, Solana tx, or EIP-712 JSON (also positional)',
  '  --input-file <path> Read the same kinds of payload from a file',
  '  --batch-file <path> Analyze many payloads from a file (one per line, # comments)',
  '  --json             Print a JSON report',
  '  --html             Print a standalone HTML report',
  '  --sarif            Print a SARIF 2.1.0 report for CI annotations',
  '  --sarif-uri <path> Artifact URI used by --sarif (default: transaction)',
  '  --summary          Print one line: severity, risk count, and risk ids',
  '  --fail-on <level>  Exit 2 when the report is at or above info, warn, or high',
  '  --ignore <ids>    Comma-separated risk ids to leave out of the report',
  '  --ignore-file <f> Read risk ids to leave out from a file (one per line, # comments)',
  '  --only <ids>      Comma-separated risk ids to keep; all others are left out',
  '  --output <path>   Write the printed report to this file as well as stdout',
  '  --quiet           Print nothing to stdout; --output and --fail-on still work',
  '  --strict          Exit 1 when a payload is not a supported call',
  '  --jsonl           Print compact JSON, one object per line (a batch is NDJSON)',
  '  --github          Print GitHub Actions annotations on stderr for each finding',
  '  --markdown        Print a Markdown findings table (job summary or PR comment)',
  '  --junit           Print JUnit XML so CI can list each risk as a failed test',
  '  --csv             Print a CSV findings table (severity, id, reason)',
  '  --checkstyle      Print Checkstyle XML so Jenkins or GitLab can list each risk',
  '  --code-quality    Print GitLab Code Quality JSON (one issue per risk)',
  '  --gcc             Print GCC-style diagnostics (file:line:column: error: ...)',
  '  --teamcity        Print TeamCity inspections so CI can list each risk',
  '  --tap             Print TAP 13 so CI can list each risk as a failed test',
  '  --azure           Print Azure Pipelines issues so CI can list each risk',
  '  --rdjson          Print reviewdog RDJSON so CI can list each risk',
  '  --sonar           Print SonarQube issues so CI can list each risk',
  '  --msbuild         Print MSBuild diagnostics so CI can list each risk',
  '  --sast            Print GitLab SAST JSON so CI can list each risk',
  '  --bitbucket       Print Bitbucket Code Insights so CI can list each risk',
  '  --min-severity <level> Leave out risks below info, warn, or high',
  '  --diff             Compare two payloads (baseline then candidate)',
  '  --from <addr>      Sender address used in simulation deltas',
  '  --config <file>    Allow/block list JSON',
  '  --fees             Parse EIP-1559 fee fields from a raw tx',
  '  --chainId          Print the EIP-155 chain id from a raw tx',
  '  --rpc <url>        Also run a live eth_call on this RPC (off by default)',
  '  --to <addr>        Call target for bare calldata (NFT vs ERC-20 approve; also used with --rpc)',
  '  --block <tag|n>    Block for --rpc: latest (default), pending, safe, finalized, or a number',
  '  --schema           Print the JSON Schema for --json reports',
  '  --list-risks       Print every known risk id with its severity and reason (--json for data)',
  '  --explain <risk-id> Print the severity and reason of one risk id (--json for data)',
  '  --version          Print the package version',
  '  --help             Show this help',
  '',
  'Example: tx-sim-risk 0x095ea7b3....',
];

/** Flags that stand alone (no following value). */
export const BOOLEAN_FLAGS = [
  '--json',
  '--html',
  '--sarif',
  '--summary',
  '--quiet',
  '--strict',
  '--jsonl',
  '--github',
  '--markdown',
  '--junit',
  '--csv',
  '--checkstyle',
  '--code-quality',
  '--gcc',
  '--teamcity',
  '--tap',
  '--azure',
  '--rdjson',
  '--sonar',
  '--msbuild',
  '--sast',
  '--bitbucket',
  '--diff',
  '--fees',
  '--solana',
  '--schema',
  '--list-risks',
  '--chainId',
  '--chainid',
  '--help',
  '-h',
  '--version',
  '-V',
] as const;

/** Flags whose next argv token is a value, not a payload. */
export const VALUE_FLAGS = [
  '--data',
  '--from',
  '--config',
  '--rpc',
  '--to',
  '--block',
  '--sarif-uri',
  '--fail-on',
  '--ignore',
  '--ignore-file',
  '--only',
  '--output',
  '--min-severity',
  '--explain',
  '--input-file',
  '--batch-file',
] as const;

/**
 * True when argv contains one of `names` as a bare token. `--name=value`
 * forms are ignored; use {@link flagValue} for those.
 */
export function hasFlag(
  argv: readonly string[],
  names: readonly string[]
): boolean {
  const exact = new Set(names);
  return argv.some((arg) => exact.has(arg));
}

/**
 * Read `--name value` or `--name=value` from argv. The last occurrence wins.
 * A bare flag with no following token is ignored.
 */
export function flagValue(
  argv: readonly string[],
  names: readonly string[]
): string | undefined {
  const exact = new Set(names);
  let found: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    for (const name of names) {
      if (arg.startsWith(`${name}=`)) {
        found = arg.slice(name.length + 1);
      }
    }
    if (exact.has(arg) && argv[i + 1] !== undefined) {
      found = argv[i + 1];
      i++;
    }
  }
  return found;
}

/**
 * True when `arg` is a known flag or the value of a known `--name value`
 * pair, so it must not be treated as calldata.
 */
export function isReservedArg(
  argv: readonly string[],
  index: number
): boolean {
  const arg = argv[index];
  if (arg == null) return false;
  if ((BOOLEAN_FLAGS as readonly string[]).includes(arg)) return true;
  for (const name of VALUE_FLAGS) {
    if (arg === name || arg.startsWith(`${name}=`)) return true;
  }
  if (index > 0) {
    const prev = argv[index - 1];
    if (prev != null && (VALUE_FLAGS as readonly string[]).includes(prev)) {
      return true;
    }
  }
  return false;
}

/**
 * Build report options from `--from`, `--to`, and `--config`. Throws if
 * `--config` points at a missing or invalid file. Returns undefined when
 * none of those flags is present, so callers can skip allocating an
 * options object.
 */
export function reportOptionsFromArgv(
  argv: readonly string[]
): ReportOptions | undefined {
  const from = flagValue(argv, ['--from']);
  const to = flagValue(argv, ['--to']);
  const configPath = flagValue(argv, ['--config']);
  const lists = configPath ? loadAddressLists(configPath) : undefined;
  if (!from && !to && !lists) return undefined;
  const options: ReportOptions = {};
  if (from) options.from = from;
  if (to) options.to = to;
  if (lists) options.lists = lists;
  return options;
}

export type LiveCallCliOptions = LiveCallInputOptions & { rpcUrl: string };

/**
 * Read `--rpc`, `--to`, and `--block`. Returns undefined when `--rpc` is
 * absent, so the default run never touches the network. `--to` is also an
 * offline classification hint (see {@link reportOptionsFromArgv}). `--block`
 * without `--rpc` is an error rather than being silently ignored.
 */
export function liveCallOptionsFromArgv(
  argv: readonly string[]
): LiveCallCliOptions | undefined {
  const rpc = flagValue(argv, ['--rpc']);
  const to = flagValue(argv, ['--to']);
  const block = flagValue(argv, ['--block']);
  if (rpc == null) {
    if (block != null) {
      throw new Error('--block needs --rpc');
    }
    return undefined;
  }
  const options: LiveCallCliOptions = { rpcUrl: parseRpcUrl(rpc) };
  if (to != null) options.to = to;
  if (block != null) {
    parseLiveCallBlock(block);
    options.block = block;
  }
  return options;
}

/**
 * Read `--fail-on <info|warn|high>`. Returns undefined when the flag is
 * absent. A missing or unknown level is an error, so a typo in CI cannot
 * quietly turn the gate off.
 */
export function failOnFromArgv(
  argv: readonly string[]
): RiskSeverity | undefined {
  const present = argv.some(
    (arg) => arg === '--fail-on' || arg.startsWith('--fail-on=')
  );
  if (!present) return undefined;
  const value = flagValue(argv, ['--fail-on']);
  if (value === undefined) {
    throw new Error('--fail-on needs a level: info, warn, or high');
  }
  return parseSeverity(value);
}

/**
 * Read `--explain <risk-id>`. Returns undefined when the flag is absent.
 * A missing id is an error; whether the id exists is checked by the caller.
 */
export function explainFromArgv(argv: readonly string[]): string | undefined {
  const present = argv.some(
    (arg) => arg === '--explain' || arg.startsWith('--explain=')
  );
  if (!present) return undefined;
  const value = flagValue(argv, ['--explain']);
  if (value === undefined || value.trim() === '' || value.startsWith('--')) {
    throw new Error('--explain needs a risk id');
  }
  return value;
}

/**
 * Read `--min-severity <info|warn|high>`. Returns undefined when the flag is
 * absent. Risks below the level are left out of the report. A missing or
 * unknown level is an error, so a typo cannot quietly show everything.
 */
export function minSeverityFromArgv(
  argv: readonly string[]
): RiskSeverity | undefined {
  const present = argv.some(
    (arg) => arg === '--min-severity' || arg.startsWith('--min-severity=')
  );
  if (!present) return undefined;
  const value = flagValue(argv, ['--min-severity']);
  if (value === undefined) {
    throw new Error('--min-severity needs a level: info, warn, or high');
  }
  return parseSeverity(value);
}

/**
 * Read `--ignore <id,id,...>` and `--ignore-file <path>`. Returns an empty
 * list when neither flag is present; with both, the ids are merged. A missing
 * value, an unreadable file or an unknown risk id is an error, so a typo
 * cannot quietly leave a finding in (or a waiver out) of a CI run.
 */
export function ignoreFromArgv(argv: readonly string[]): string[] {
  const ids: string[] = [];
  const hasIgnore = argv.some(
    (arg) => arg === '--ignore' || arg.startsWith('--ignore=')
  );
  if (hasIgnore) {
    const value = flagValue(argv, ['--ignore']);
    if (value === undefined) {
      throw new Error('--ignore needs one or more comma-separated risk ids');
    }
    ids.push(...parseIgnoreList(value));
  }
  const hasFile = argv.some(
    (arg) => arg === '--ignore-file' || arg.startsWith('--ignore-file=')
  );
  if (hasFile) {
    const path = flagValue(argv, ['--ignore-file']);
    if (path === undefined || path === '') {
      throw new Error('--ignore-file needs a file path');
    }
    let text: string;
    try {
      text = readFileSync(path, 'utf8');
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(`Cannot read ignore file "${path}": ${reason}`);
    }
    try {
      for (const id of parseIgnoreFile(text)) {
        if (!ids.includes(id)) ids.push(id);
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(`${path}: ${reason}`);
    }
  }
  return ids;
}

/**
 * Read `--only <id,id,...>`. Returns an empty list when the flag is absent,
 * meaning every risk is kept. A missing value or an unknown risk id is an
 * error, so a typo cannot quietly drop every finding from a CI run.
 */
export function onlyFromArgv(argv: readonly string[]): string[] {
  const present = argv.some(
    (arg) => arg === '--only' || arg.startsWith('--only=')
  );
  if (!present) return [];
  const value = flagValue(argv, ['--only']);
  if (value === undefined) {
    throw new Error('--only needs one or more comma-separated risk ids');
  }
  return parseOnlyList(value);
}

/**
 * Read `--output <path>`. Returns undefined when the flag is absent. A missing
 * path is an error, so a CI step cannot think it saved a report that never
 * landed. Whether the path can be written is checked when the report is ready.
 */
export function outputPathFromArgv(argv: readonly string[]): string | undefined {
  const present = argv.some(
    (arg) => arg === '--output' || arg.startsWith('--output=')
  );
  if (!present) return undefined;
  const value = flagValue(argv, ['--output']);
  if (value === undefined || value.trim() === '' || value.startsWith('--')) {
    throw new Error('--output needs a file path');
  }
  return value;
}

/**
 * Collect every `--input-file <path>` / `--input-file=path` in argv order.
 * Returns an empty list when the flag is absent. A missing or flag-like
 * path is an error, so a CI step cannot think it read a payload it never
 * opened. The files themselves are read by the caller.
 */
export function inputFilePathsFromArgv(argv: readonly string[]): string[] {
  return filePathsFromArgv(argv, '--input-file');
}

/**
 * Collect every `--batch-file <path>` / `--batch-file=path` in argv order.
 * Same missing-path rules as {@link inputFilePathsFromArgv}. The files
 * themselves are read by the caller.
 */
export function batchFilePathsFromArgv(argv: readonly string[]): string[] {
  return filePathsFromArgv(argv, '--batch-file');
}

/**
 * Throw when a decoder produced nothing. `--strict` uses this so a CI run
 * cannot treat an unrecognized payload as a clean unknown report. `where`
 * names the payload in a batch (`payload 2`) or a `--diff` side.
 */
export function rejectUnknownReport(
  report: JsonReport | null | undefined,
  where?: string
): void {
  if (report != null) return;
  throw new Error(
    where ? `${where} is not a supported call` : 'no supported call found'
  );
}

function filePathsFromArgv(argv: readonly string[], name: string): string[] {
  const paths: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === name) {
      const value = argv[i + 1];
      if (value === undefined || value.trim() === '' || value.startsWith('--')) {
        throw new Error(`${name} needs a file path`);
      }
      paths.push(value);
      i++;
      continue;
    }
    if (arg.startsWith(`${name}=`)) {
      const value = arg.slice(name.length + 1);
      if (value.trim() === '') {
        throw new Error(`${name} needs a file path`);
      }
      paths.push(value);
    }
  }
  return paths;
}
