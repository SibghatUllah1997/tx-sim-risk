import { readFileSync } from 'node:fs';
import { isTypedDataInput } from './evm/typedData';
import { classifyCliInput } from './payload';

const UTF8_BOM = '\uFEFF';

function stripBom(text: string): string {
  return text.startsWith(UTF8_BOM) ? text.slice(1) : text;
}

/**
 * Turn a classified blob into a payload, or throw a message that names
 * `where` (a file path or "line N") so the CLI can point at the bad input.
 */
export function payloadFromClassified(
  input: string,
  where: string
): string {
  const classified = classifyCliInput(input);
  if (classified.kind === 'empty') {
    throw new Error(`${where} is empty`);
  }
  if (classified.kind === 'invalid-hex') {
    throw new Error(`${where} is not valid hex`);
  }
  if (
    classified.kind === 'hex' ||
    classified.kind === 'base64' ||
    classified.kind === 'typed-data'
  ) {
    return classified.value;
  }
  throw new Error(
    `${where} is not hex calldata, a raw transaction, a Solana tx, or typed data`
  );
}

/**
 * Read one payload from a file's text. Leading UTF-8 BOM and surrounding
 * whitespace are ignored so a file saved with a trailing newline still
 * works. Comments are not stripped: use a batch file for those.
 */
export function payloadFromFileText(text: string): string {
  return payloadFromClassified(stripBom(text), 'the file');
}

/**
 * Read one payload from a UTF-8 file. Missing, empty, or unreadable files
 * throw with the path in the message so a CI log can name the artifact.
 */
export function readPayloadFile(path: string): string {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Cannot read input file "${path}": ${reason}`);
  }
  try {
    return payloadFromFileText(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`${path}: ${reason}`);
  }
}

/**
 * Read payloads from a batch file: one per line. `#` starts a comment
 * (on its own line or after a payload) and blank lines are skipped. A line
 * of typed-data JSON is taken whole, since a `#` can be part of it. An
 * invalid line is an error that names its number, and a file with no
 * payloads at all is an error too.
 */
export function parseBatchFile(text: string): string[] {
  const payloads: string[] = [];
  const lines = stripBom(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const raw = (isTypedDataInput(line) ? line : line.replace(/#.*$/, '')).trim();
    if (raw === '') continue;
    payloads.push(payloadFromClassified(raw, `line ${i + 1}`));
  }
  if (payloads.length === 0) {
    throw new Error('the batch file has no payloads');
  }
  return payloads;
}

/**
 * Read a batch file from disk. Missing or unreadable files throw with
 * the path in the message; parse errors are prefixed the same way.
 */
export function readBatchFile(path: string): string[] {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Cannot read batch file "${path}": ${reason}`);
  }
  try {
    return parseBatchFile(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`${path}: ${reason}`);
  }
}
