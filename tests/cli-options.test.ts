import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BLOCKLISTED_SPENDER_RISK,
  UNLIMITED_APPROVAL_RISK,
  isAllowlisted,
  isBlocklisted,
  loadAddressLists,
} from '../src';
import {
  CLI_USAGE_LINES,
  failOnFromArgv,
  flagValue,
  hasFlag,
  ignoreFromArgv,
  isReservedArg,
  liveCallOptionsFromArgv,
  minSeverityFromArgv,
  onlyFromArgv,
  outputPathFromArgv,
  inputFilePathsFromArgv,
  batchFilePathsFromArgv,
  rejectUnknownReport,
  reportOptionsFromArgv,
  explainFromArgv,
} from '../src/cliOptions';
import { generateJsonReport } from '../src/report';

function word(hexNoPrefix: string): string {
  return hexNoPrefix.padStart(64, '0');
}

function approve(spenderNo0x: string, amountHex: string): string {
  return `0x095ea7b3${word(`000000000000000000000000${spenderNo0x}`)}${word(amountHex)}`;
}

const EXAMPLE_CONFIG = join(__dirname, '..', 'examples', 'risk-lists.json');
const BLOCKED = 'badc0ffee0000000000000000000000000000001';
const ROUTER = '7a250d5630b4cf539739df2c5dacb4c659f2488d';

describe('flagValue', () => {
  it('reads space-separated and equals forms; last occurrence wins', () => {
    expect(flagValue(['--config', 'a.json'], ['--config'])).toBe('a.json');
    expect(flagValue(['--config=b.json'], ['--config'])).toBe('b.json');
    expect(
      flagValue(['--config', 'first.json', '--config=second.json'], ['--config'])
    ).toBe('second.json');
    expect(flagValue(['--json'], ['--config'])).toBeUndefined();
    expect(flagValue(['--config'], ['--config'])).toBeUndefined();
  });
});

describe('hasFlag and isReservedArg', () => {
  it('matches bare boolean flags and ignores --name=value forms', () => {
    expect(hasFlag(['--json', '0xab'], ['--json'])).toBe(true);
    expect(hasFlag(['--json=true'], ['--json'])).toBe(false);
    expect(hasFlag(['--help'], ['--help', '-h'])).toBe(true);
    expect(hasFlag(['-V'], ['--version', '-V'])).toBe(true);
    expect(hasFlag(['--schema'], ['--help'])).toBe(false);
  });

  it('treats known flags and their values as reserved so they are not calldata', () => {
    const argv = ['--from', '0x' + '11'.repeat(20), '--json', '0xab'];
    expect(isReservedArg(argv, 0)).toBe(true);
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 2)).toBe(true);
    expect(isReservedArg(argv, 3)).toBe(false);
    expect(isReservedArg(['--from=0xab'], 0)).toBe(true);
    expect(isReservedArg(['--summary', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--summary', '0xab'], ['--summary'])).toBe(true);
    expect(isReservedArg(['--quiet', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--quiet', '0xab'], ['--quiet'])).toBe(true);
    expect(isReservedArg(['--strict', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--strict', '0xab'], ['--strict'])).toBe(true);
    expect(isReservedArg(['--jsonl', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--jsonl', '0xab'], ['--jsonl'])).toBe(true);
    expect(isReservedArg(['--github', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--github', '0xab'], ['--github'])).toBe(true);
    expect(isReservedArg(['--markdown', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--markdown', '0xab'], ['--markdown'])).toBe(true);
    expect(isReservedArg(['--junit', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--junit', '0xab'], ['--junit'])).toBe(true);
    expect(isReservedArg(['--csv', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--csv', '0xab'], ['--csv'])).toBe(true);
    expect(isReservedArg(['--checkstyle', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--checkstyle', '0xab'], ['--checkstyle'])).toBe(true);
    expect(isReservedArg(['--code-quality', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--code-quality', '0xab'], ['--code-quality'])).toBe(true);
    expect(isReservedArg(['--gcc', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--gcc', '0xab'], ['--gcc'])).toBe(true);
    expect(isReservedArg(['--teamcity', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--teamcity', '0xab'], ['--teamcity'])).toBe(true);
    expect(isReservedArg(['--tap', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--tap', '0xab'], ['--tap'])).toBe(true);
    expect(isReservedArg(['--azure', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--azure', '0xab'], ['--azure'])).toBe(true);
    expect(isReservedArg(['--rdjson', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--rdjson', '0xab'], ['--rdjson'])).toBe(true);
    expect(isReservedArg(['--sonar', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--sonar', '0xab'], ['--sonar'])).toBe(true);
    expect(isReservedArg(['--msbuild', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--msbuild', '0xab'], ['--msbuild'])).toBe(true);
    expect(isReservedArg(['--sast', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--sast', '0xab'], ['--sast'])).toBe(true);
    expect(isReservedArg(['--bitbucket', '0xab'], 0)).toBe(true);
    expect(hasFlag(['--bitbucket', '0xab'], ['--bitbucket'])).toBe(true);
  });
});

describe('CLI_USAGE_LINES', () => {
  it('starts with the usage synopsis the e2e tests match', () => {
    expect(CLI_USAGE_LINES[0]).toMatch(/^Usage: tx-sim-risk /);
    expect(CLI_USAGE_LINES.join('\n')).toContain('--version');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--help');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--sarif');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--sarif-uri <path>');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--diff');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--summary');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--quiet');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--strict');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--jsonl');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--github');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--markdown');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--junit');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--csv');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--checkstyle');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--code-quality');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--gcc');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--teamcity');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--tap');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--azure');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--rdjson');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--sonar');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--msbuild');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--sast');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--bitbucket');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--to <addr>');
  });
});

describe('reportOptionsFromArgv', () => {
  it('returns undefined when neither --from, --to, nor --config is set', () => {
    expect(reportOptionsFromArgv(['--json', '0xabc'])).toBeUndefined();
  });

  it('passes --from through without requiring a config file', () => {
    const options = reportOptionsFromArgv(['--from', '0x' + '11'.repeat(20)]);
    expect(options?.from).toBe('0x' + '11'.repeat(20));
    expect(options?.lists).toBeUndefined();
  });

  it('passes --to through without requiring --rpc', () => {
    const to = '0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d';
    const options = reportOptionsFromArgv(['--to', to, approve(ROUTER, '2a')]);
    expect(options?.to).toBe(to);
    const report = generateJsonReport(approve(ROUTER, '2a'), options)!;
    expect(report.type).toBe('erc721_approve');
  });

  it('loads --config into report options used by generateJsonReport', () => {
    const options = reportOptionsFromArgv(['--config', EXAMPLE_CONFIG]);
    expect(options?.lists).toBeDefined();
    const report = generateJsonReport(approve(BLOCKED, '64'), options)!;
    expect(report.risks).toContain(BLOCKLISTED_SPENDER_RISK);
  });

  it('throws when --config points at a missing file', () => {
    expect(() =>
      reportOptionsFromArgv(['--config', join(tmpdir(), 'no-such-lists.json')])
    ).toThrow(/Cannot read config/);
  });

  it('throws when --config is not valid JSON', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tx-sim-risk-cli-'));
    const path = join(dir, 'bad.json');
    writeFileSync(path, '{');
    expect(() => reportOptionsFromArgv(['--config=' + path])).toThrow(
      /is not valid JSON/
    );
  });
});

describe('example risk-lists.json', () => {
  it('allows the Uniswap V2 router and blocks the fixture spender', () => {
    const lists = loadAddressLists(EXAMPLE_CONFIG);
    expect(isAllowlisted(`0x${ROUTER}`, lists)).toBe(true);
    expect(isBlocklisted(`0x${BLOCKED}`, lists)).toBe(true);
  });
});

describe('liveCallOptionsFromArgv', () => {
  it('stays offline unless --rpc is given', () => {
    expect(liveCallOptionsFromArgv(['--json', '0xabc'])).toBeUndefined();
  });

  it('reads --rpc, --to, and --block', () => {
    expect(
      liveCallOptionsFromArgv([
        '--rpc',
        'http://127.0.0.1:8545',
        '--to=0x' + 'cc'.repeat(20),
        '--block',
        'finalized',
      ])
    ).toEqual({
      rpcUrl: 'http://127.0.0.1:8545/',
      to: '0x' + 'cc'.repeat(20),
      block: 'finalized',
    });
  });

  it('rejects --block without --rpc, a bad URL, and a bad block', () => {
    expect(liveCallOptionsFromArgv(['--to', '0x' + 'cc'.repeat(20)])).toBeUndefined();
    expect(() => liveCallOptionsFromArgv(['--block', 'latest'])).toThrow(
      /needs --rpc/
    );
    expect(() => liveCallOptionsFromArgv(['--rpc', 'ws://x'])).toThrow(/http\(s\)/);
    expect(() => liveCallOptionsFromArgv(['--rpc', 'http://x', '--block', 'soon'])).toThrow(/--block/);
  });

  it('reserves the live-call flag values so they are not read as calldata', () => {
    const argv = ['--to', '0x' + 'cc'.repeat(20), '--block', '0x10', '0xab'];
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 3)).toBe(true);
    expect(isReservedArg(argv, 4)).toBe(false);
  });
});

describe('failOnFromArgv', () => {
  it('is undefined when the flag is not used', () => {
    expect(failOnFromArgv(['0x095ea7b3', '--json'])).toBeUndefined();
  });

  it('reads the level in both forms and ignores case', () => {
    expect(failOnFromArgv(['--fail-on', 'high', '0xabcd'])).toBe('high');
    expect(failOnFromArgv(['0xabcd', '--fail-on=WARN'])).toBe('warn');
  });

  it('rejects a missing or unknown level', () => {
    expect(() => failOnFromArgv(['0xabcd', '--fail-on'])).toThrow(/needs a level/);
    expect(() => failOnFromArgv(['--fail-on', 'severe'])).toThrow(/Unknown severity/);
  });

  it('keeps the level out of the payload candidates', () => {
    const argv = ['--fail-on', 'high', '0xabcd'];
    expect(isReservedArg(argv, 0)).toBe(true);
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 2)).toBe(false);
    expect(CLI_USAGE_LINES.join('\n')).toContain('--fail-on <level>');
  });
});

describe('ignoreFromArgv', () => {
  it('is empty when the flag is not used', () => {
    expect(ignoreFromArgv(['0xabcd', '--json'])).toEqual([]);
  });

  it('reads one or several ids in both forms', () => {
    expect(ignoreFromArgv(['--ignore', UNLIMITED_APPROVAL_RISK, '0xabcd'])).toEqual([
      UNLIMITED_APPROVAL_RISK,
    ]);
    expect(
      ignoreFromArgv([`--ignore=${UNLIMITED_APPROVAL_RISK},${BLOCKLISTED_SPENDER_RISK}`])
    ).toEqual([UNLIMITED_APPROVAL_RISK, BLOCKLISTED_SPENDER_RISK]);
  });

  it('rejects a missing value or an unknown id', () => {
    expect(() => ignoreFromArgv(['0xabcd', '--ignore'])).toThrow(/needs one or more/);
    expect(() => ignoreFromArgv(['--ignore', 'nope'])).toThrow(/Unknown risk id "nope"/);
  });

  it('reads risk ids from --ignore-file and merges them with --ignore', () => {
    const dir = mkdtempSync(join(tmpdir(), 'txsim-ignore-'));
    const file = join(dir, 'ignore.txt');
    writeFileSync(file, `# accepted\n${BLOCKLISTED_SPENDER_RISK}\n${UNLIMITED_APPROVAL_RISK} # router\n`);
    expect(ignoreFromArgv(['--ignore-file', file])).toEqual([
      BLOCKLISTED_SPENDER_RISK,
      UNLIMITED_APPROVAL_RISK,
    ]);
    expect(ignoreFromArgv([`--ignore-file=${file}`, '--ignore', UNLIMITED_APPROVAL_RISK])).toEqual([
      UNLIMITED_APPROVAL_RISK,
      BLOCKLISTED_SPENDER_RISK,
    ]);
  });

  it('rejects a missing, unreadable, or bad ignore file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'txsim-ignore-'));
    const bad = join(dir, 'bad.txt');
    writeFileSync(bad, 'unlimited_aproval\n');
    expect(() => ignoreFromArgv(['0xabcd', '--ignore-file'])).toThrow(/needs a file path/);
    expect(() => ignoreFromArgv(['--ignore-file', join(dir, 'missing.txt')])).toThrow(
      /Cannot read ignore file/
    );
    expect(() => ignoreFromArgv(['--ignore-file', bad])).toThrow(/bad\.txt: Unknown risk id "unlimited_aproval" on line 1/);
  });

  it('keeps the ignore file path out of the payload candidates', () => {
    const argv = ['--ignore-file', 'ignore.txt', '0xabcd'];
    expect(isReservedArg(argv, 0)).toBe(true);
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 2)).toBe(false);
    expect(CLI_USAGE_LINES.join('\n')).toContain('--ignore-file <f>');
  });

  it('keeps the ids out of the payload candidates', () => {
    const argv = ['--ignore', UNLIMITED_APPROVAL_RISK, '0xabcd'];
    expect(isReservedArg(argv, 0)).toBe(true);
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 2)).toBe(false);
    expect(CLI_USAGE_LINES.join('\n')).toContain('--ignore <ids>');
  });
});

describe('onlyFromArgv', () => {
  it('is empty when the flag is not used', () => {
    expect(onlyFromArgv(['0xabcd', '--json'])).toEqual([]);
  });

  it('reads one or several ids in both forms', () => {
    expect(onlyFromArgv(['--only', UNLIMITED_APPROVAL_RISK, '0xabcd'])).toEqual([
      UNLIMITED_APPROVAL_RISK,
    ]);
    expect(
      onlyFromArgv([`--only=${UNLIMITED_APPROVAL_RISK},${BLOCKLISTED_SPENDER_RISK}`])
    ).toEqual([UNLIMITED_APPROVAL_RISK, BLOCKLISTED_SPENDER_RISK]);
  });

  it('rejects a missing value or an unknown id', () => {
    expect(() => onlyFromArgv(['0xabcd', '--only'])).toThrow(/needs one or more/);
    expect(() => onlyFromArgv(['--only', 'nope'])).toThrow(/Unknown risk id "nope"/);
  });

  it('keeps the ids out of the payload candidates', () => {
    const argv = ['--only', UNLIMITED_APPROVAL_RISK, '0xabcd'];
    expect(isReservedArg(argv, 0)).toBe(true);
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 2)).toBe(false);
    expect(CLI_USAGE_LINES.join('\n')).toContain('--only <ids>');
  });
});

describe('outputPathFromArgv', () => {
  it('is undefined when the flag is not used', () => {
    expect(outputPathFromArgv(['0xabcd', '--json'])).toBeUndefined();
  });

  it('reads the path in both forms and lets the last one win', () => {
    expect(outputPathFromArgv(['--output', 'report.json', '0xabcd'])).toBe('report.json');
    expect(outputPathFromArgv(['0xabcd', '--output=out.txt'])).toBe('out.txt');
    expect(outputPathFromArgv(['--output', 'first.json', '--output=second.json'])).toBe(
      'second.json'
    );
  });

  it('rejects a missing or flag-like path', () => {
    expect(() => outputPathFromArgv(['0xabcd', '--output'])).toThrow(/needs a file path/);
    expect(() => outputPathFromArgv(['--output='])).toThrow(/needs a file path/);
    expect(() => outputPathFromArgv(['--output', '--json'])).toThrow(/needs a file path/);
  });

  it('keeps the path out of the payload candidates', () => {
    const argv = ['--output', 'report.json', '0xabcd'];
    expect(isReservedArg(argv, 0)).toBe(true);
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 2)).toBe(false);
    expect(CLI_USAGE_LINES.join('\n')).toContain('--output <path>');
  });
});

describe('minSeverityFromArgv', () => {
  it('is undefined when the flag is not used', () => {
    expect(minSeverityFromArgv(['0x095ea7b3', '--json'])).toBeUndefined();
  });

  it('reads the level in both forms and ignores case', () => {
    expect(minSeverityFromArgv(['--min-severity', 'high', '0xabcd'])).toBe('high');
    expect(minSeverityFromArgv(['0xabcd', '--min-severity=WARN'])).toBe('warn');
  });

  it('lets the last one win', () => {
    expect(minSeverityFromArgv(['--min-severity', 'warn', '--min-severity=high'])).toBe('high');
  });

  it('rejects a missing or unknown level', () => {
    expect(() => minSeverityFromArgv(['0xabcd', '--min-severity'])).toThrow(/needs a level/);
    expect(() => minSeverityFromArgv(['--min-severity', 'severe'])).toThrow(/Unknown severity/);
  });
});

describe('inputFilePathsFromArgv', () => {
  it('is empty when the flag is not used', () => {
    expect(inputFilePathsFromArgv(['0xabcd', '--json'])).toEqual([]);
  });

  it('collects every path in argv order, in both forms', () => {
    expect(inputFilePathsFromArgv(['--input-file', 'a.hex', '0xabcd'])).toEqual([
      'a.hex',
    ]);
    expect(
      inputFilePathsFromArgv(['--input-file=first.hex', '--input-file', 'second.hex'])
    ).toEqual(['first.hex', 'second.hex']);
  });

  it('rejects a missing or flag-like path', () => {
    expect(() => inputFilePathsFromArgv(['0xabcd', '--input-file'])).toThrow(
      /needs a file path/
    );
    expect(() => inputFilePathsFromArgv(['--input-file='])).toThrow(/needs a file path/);
    expect(() => inputFilePathsFromArgv(['--input-file', '--json'])).toThrow(
      /needs a file path/
    );
  });

  it('keeps the path out of the payload candidates', () => {
    const argv = ['--input-file', 'payload.hex', '0xabcd'];
    expect(isReservedArg(argv, 0)).toBe(true);
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 2)).toBe(false);
    expect(CLI_USAGE_LINES.join('\n')).toContain('--input-file <path>');
  });
});

describe('batchFilePathsFromArgv', () => {
  it('is empty when the flag is not used', () => {
    expect(batchFilePathsFromArgv(['0xabcd', '--json'])).toEqual([]);
  });

  it('collects every path in argv order, in both forms', () => {
    expect(batchFilePathsFromArgv(['--batch-file', 'a.txt', '0xabcd'])).toEqual([
      'a.txt',
    ]);
    expect(
      batchFilePathsFromArgv(['--batch-file=first.txt', '--batch-file', 'second.txt'])
    ).toEqual(['first.txt', 'second.txt']);
  });

  it('rejects a missing or flag-like path', () => {
    expect(() => batchFilePathsFromArgv(['0xabcd', '--batch-file'])).toThrow(
      /needs a file path/
    );
    expect(() => batchFilePathsFromArgv(['--batch-file='])).toThrow(/needs a file path/);
    expect(() => batchFilePathsFromArgv(['--batch-file', '--json'])).toThrow(
      /needs a file path/
    );
  });

  it('keeps the path out of the payload candidates', () => {
    const argv = ['--batch-file', 'payloads.txt', '0xabcd'];
    expect(isReservedArg(argv, 0)).toBe(true);
    expect(isReservedArg(argv, 1)).toBe(true);
    expect(isReservedArg(argv, 2)).toBe(false);
    expect(CLI_USAGE_LINES.join('\n')).toContain('--batch-file <path>');
    expect(CLI_USAGE_LINES.join('\n')).toContain('--to <addr>');
  });
});

describe('explainFromArgv', () => {
  it('is undefined when the flag is not used', () => {
    expect(explainFromArgv(['0x095ea7b3', '--json'])).toBeUndefined();
  });

  it('reads the id in both forms', () => {
    expect(explainFromArgv(['--explain', 'unlimited_approval'])).toBe('unlimited_approval');
    expect(explainFromArgv(['--explain=burn_to_zero_address'])).toBe('burn_to_zero_address');
  });

  it('rejects a missing id', () => {
    expect(() => explainFromArgv(['--explain'])).toThrow(/needs a risk id/);
    expect(() => explainFromArgv(['--explain='])).toThrow(/needs a risk id/);
    expect(() => explainFromArgv(['--explain', '--json'])).toThrow(/needs a risk id/);
  });
});

describe('rejectUnknownReport', () => {
  it('lets a decoded report through', () => {
    const report = generateJsonReport(approve(ROUTER, '64'));
    expect(report).not.toBeNull();
    expect(() => rejectUnknownReport(report)).not.toThrow();
  });

  it('rejects a missing report, and names where it was when told', () => {
    expect(() => rejectUnknownReport(null)).toThrow(/^no supported call found$/);
    expect(() => rejectUnknownReport(undefined)).toThrow(/^no supported call found$/);
    expect(() => rejectUnknownReport(null, 'payload 2')).toThrow(
      /^payload 2 is not a supported call$/
    );
    expect(() => rejectUnknownReport(null, 'baseline')).toThrow(
      /^baseline is not a supported call$/
    );
  });
});
