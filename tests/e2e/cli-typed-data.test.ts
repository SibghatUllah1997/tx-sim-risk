import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { runCli } from './runCli';

const dir = mkdtempSync(join(tmpdir(), 'tx-sim-risk-typed-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const PERMIT = {
  types: {
    Permit: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
      { name: 'value', type: 'uint256' },
      { name: 'nonce', type: 'uint256' },
      { name: 'deadline', type: 'uint256' },
    ],
  },
  primaryType: 'Permit',
  domain: { name: 'Token', chainId: 137, verifyingContract: `0x${'cc'.repeat(20)}` },
  message: {
    owner: `0x${'11'.repeat(20)}`,
    spender: '0x7a250d5630b4cf539739df2c5dacb4c659f2488d',
    value: ((1n << 256n) - 1n).toString(),
    nonce: 0,
    deadline: 1_900_000_000,
  },
};
const UNKNOWN = {
  ...PERMIT,
  types: { Login: [{ name: 'nonce', type: 'uint256' }] },
  primaryType: 'Login',
  message: { nonce: 1 },
};

describe('CLI e2e: EIP-712 typed data', () => {
  it('reads a message from an argument and from stdin', () => {
    const text = JSON.stringify(PERMIT);
    const arg = runCli([text, '--summary']);
    expect(arg.stdout.trim()).toBe('high 1 risk: unlimited_permit');
    expect(runCli(['--summary'], text).stdout).toBe(arg.stdout);
  });

  it('reads a pretty-printed file and gates on it', () => {
    const file = join(dir, 'permit.json');
    writeFileSync(file, JSON.stringify(PERMIT, null, 2));
    const res = runCli(['--input-file', file, '--json', '--fail-on', 'high']);
    expect(res.status).toBe(2);
    expect(JSON.parse(res.stdout)).toMatchObject({
      type: 'typed_data',
      payload: { kind: 'erc20_permit', domain: { chainId: '137' } },
    });
    expect(runCli(['--input-file', file, '--chainId']).stdout).toMatch(/^Chain ID: 137\n/);
  });

  it('never passes a message whose type it does not know', () => {
    const res = runCli([JSON.stringify(UNKNOWN), '--fail-on', 'high']);
    expect(res.status).toBe(2);
    expect(res.stdout).toContain('Login (unknown type)');
  });

  it('never passes a Safe transaction whose call it cannot read', () => {
    const fields = 'address to,uint256 value,bytes data,uint8 operation,uint256 safeTxGas,uint256 baseGas,uint256 gasPrice,address gasToken,address refundReceiver,uint256 nonce';
    const zero = `0x${'0'.repeat(40)}`;
    const safeTx = (data: string) =>
      JSON.stringify({
        types: {
          SafeTx: fields.split(',').map((field) => {
            const [type, name] = field.split(' ');
            return { type, name };
          }),
        },
        primaryType: 'SafeTx',
        domain: { chainId: 1, verifyingContract: `0x${'5a'.repeat(20)}` },
        message: {
          to: `0x${'cc'.repeat(20)}`,
          value: '1',
          data,
          operation: 0,
          safeTxGas: 0,
          baseGas: 0,
          gasPrice: 0,
          gasToken: zero,
          refundReceiver: zero,
          nonce: 1,
        },
      });
    const unread = runCli([safeTx('0x12345678'), '--fail-on', 'high']);
    expect(unread.status).toBe(2);
    expect(unread.stdout).toContain('safeTx.inner');
    expect(runCli([safeTx('0x'), '--fail-on', 'high']).status).toBe(0);
  });

  it('exits 1 with a reason for a message it cannot read', () => {
    const broken = structuredClone(PERMIT) as { message: Record<string, unknown> };
    delete broken.message.spender;
    const res = runCli([JSON.stringify(broken)]);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('message.spender is missing');
    expect(runCli(['{"a": 1}']).stderr).toContain('needs a "types" object');
  });
});
