import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MIN_BASE64_PAYLOAD_LENGTH } from '../src/payload';
import {
  parseBatchFile,
  payloadFromClassified,
  payloadFromFileText,
  readBatchFile,
  readPayloadFile,
} from '../src/payloadFile';

const APPROVE =
  '0x095ea7b30000000000000000000000007a250d5630b4cf539739df2c5dacb4c659f2488d' +
  'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';
const BASE64 = 'A'.repeat(MIN_BASE64_PAYLOAD_LENGTH);

function tmpNamed(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'txsim-payload-')), name);
}

describe('payloadFromFileText', () => {
  it('accepts hex and long base64, and trims whitespace and a UTF-8 BOM', () => {
    expect(payloadFromFileText(APPROVE)).toBe(APPROVE);
    expect(payloadFromFileText(`\n  ${APPROVE}\n`)).toBe(APPROVE);
    expect(payloadFromFileText(`\uFEFF${APPROVE}`)).toBe(APPROVE);
    expect(payloadFromFileText(BASE64)).toBe(BASE64);
  });

  it('rejects empty, invalid hex, and other text', () => {
    expect(() => payloadFromFileText('')).toThrow(/the file is empty/);
    expect(() => payloadFromFileText('   \n')).toThrow(/the file is empty/);
    expect(() => payloadFromFileText('0xzzzz')).toThrow(/the file is not valid hex/);
    expect(() => payloadFromFileText('hello')).toThrow(
      /the file is not hex calldata, a raw transaction, a Solana tx, or typed data/
    );
  });
});

describe('payloadFromClassified', () => {
  it('names the source in the error so a batch line can point at itself', () => {
    expect(() => payloadFromClassified('', 'line 3')).toThrow(/line 3 is empty/);
    expect(() => payloadFromClassified('0xabc', 'line 4')).toThrow(
      /line 4 is not valid hex/
    );
    expect(payloadFromClassified(`  ${APPROVE}  `, 'line 1')).toBe(APPROVE);
  });
});

describe('readPayloadFile', () => {
  it('reads a UTF-8 file and returns the trimmed payload', () => {
    const path = tmpNamed('tx.hex');
    writeFileSync(path, `${APPROVE}\n`);
    expect(readPayloadFile(path)).toBe(APPROVE);
  });

  it('prefixes file errors with the path', () => {
    const missing = join(tmpdir(), 'txsim-no-such-payload.hex');
    expect(() => readPayloadFile(missing)).toThrow(
      new RegExp(`Cannot read input file "${missing.replace(/\\/g, '\\\\')}"`)
    );

    const empty = tmpNamed('empty.hex');
    writeFileSync(empty, '\n');
    expect(() => readPayloadFile(empty)).toThrow(
      new RegExp(`${empty.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: the file is empty`)
    );
  });
});

const BURN =
  '0xa9059cbb0000000000000000000000000000000000000000000000000000000000000000' +
  '0000000000000000000000000000000000000000000000000000000000000001';

describe('parseBatchFile', () => {
  it('skips blanks and # comments, and keeps payloads in file order', () => {
    const text = [
      '# review before signing',
      '',
      `${APPROVE}  # unlimited router grant`,
      BURN,
      '   ',
    ].join('\n');
    expect(parseBatchFile(text)).toEqual([APPROVE, BURN]);
  });

  it('strips a UTF-8 BOM on the first line', () => {
    expect(parseBatchFile(`\uFEFF${APPROVE}\n${BURN}`)).toEqual([APPROVE, BURN]);
  });

  it('rejects an empty file, a junk line, and invalid hex with the line number', () => {
    expect(() => parseBatchFile('# only comments\n\n')).toThrow(
      /the batch file has no payloads/
    );
    expect(() => parseBatchFile('hello\n')).toThrow(
      /line 1 is not hex calldata, a raw transaction, a Solana tx, or typed data/
    );
    expect(() => parseBatchFile(`${APPROVE}\n0xzzzz\n`)).toThrow(
      /line 2 is not valid hex/
    );
  });
});

describe('readBatchFile', () => {
  it('reads a UTF-8 list and prefixes parse errors with the path', () => {
    const path = tmpNamed('batch.txt');
    writeFileSync(path, `# n\n${APPROVE}\n${BURN}\n`);
    expect(readBatchFile(path)).toEqual([APPROVE, BURN]);

    const missing = join(tmpdir(), 'txsim-no-such-batch.txt');
    expect(() => readBatchFile(missing)).toThrow(
      new RegExp(`Cannot read batch file "${missing.replace(/\\/g, '\\\\')}"`)
    );

    const bad = tmpNamed('bad.txt');
    writeFileSync(bad, '0xabc\n');
    expect(() => readBatchFile(bad)).toThrow(/line 1 is not valid hex/);
  });
});
