import { describe, expect, it } from 'vitest';
import { encodeFunctionData, encodePacked, parseAbi, size, type Hex } from 'viem';
import {
  MAX_MULTICALL_CALLS,
  MULTI_SEND_CONTRACTS,
  assertValidReport,
  decodeMulticall,
  formatPlainTextReport,
  generateJsonReport,
  renderHtmlReport,
} from '../src';

const TOKEN: Hex = '0xcccccccccccccccccccccccccccccccccccccccc';
const ROUTER: Hex = '0x7a250d5630b4cf539739df2c5dacb4c659f2488d';
const FRIEND: Hex = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const DRAINER: Hex = '0xbad0000000000000000000000000000000000001';
const MULTI_SEND: Hex = '0x40a2accbd92bca938b02010e17a5b8929b49130d';
const COPYCAT: Hex = '0x40a2accbd92bca938b02010e17a5b8929b49130e';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';
const MAX = (1n << 256n) - 1n;

const ABI = parseAbi([
  'function approve(address spender, uint256 value)',
  'function transfer(address to, uint256 value)',
  'function multiSend(bytes transactions)',
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
]);

const approve = (spender: Hex, amount: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'approve', args: [spender, amount] });
const transfer = (to: Hex, amount: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'transfer', args: [to, amount] });

type Call = { to?: Hex; value?: bigint; data?: Hex; operation?: number };

const pack = ({ to = TOKEN, value = 0n, data = '0x', operation = 0 }: Call): string =>
  encodePacked(
    ['uint8', 'address', 'uint256', 'uint256', 'bytes'],
    [operation, to, value, BigInt(size(data)), data]
  ).slice(2);

const send = (packed: string): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'multiSend', args: [`0x${packed}`] });
const multiSend = (...calls: Call[]): Hex => send(calls.map(pack).join(''));

/** A Safe transaction that runs `data` at `to`, by DelegateCall unless told not to. */
const exec = (data: Hex, to = MULTI_SEND, operation = 1): Hex =>
  encodeFunctionData({
    abi: ABI,
    functionName: 'execTransaction',
    args: [to, 0n, data, operation, 0n, 0n, 0n, ZERO, ZERO, `0x${'ab'.repeat(65)}`],
  });

function report(data: Hex) {
  const result = generateJsonReport(data);
  if (!result) throw new Error('not decoded');
  assertValidReport(result);
  renderHtmlReport(result);
  return result;
}

describe('decodeMulticall: multiSend', () => {
  it('splits the packed calls', () => {
    const batch = decodeMulticall(
      multiSend({ data: transfer(FRIEND, 5n) }, { to: FRIEND, value: 7n })
    );
    expect(batch).toMatchObject({
      variant: 'multi_send',
      signature: 'multiSend(bytes)',
      forwardsAsContract: false,
      totalValue: 7n,
      calls: [
        { target: TOKEN, data: transfer(FRIEND, 5n), value: 0n, operation: 'call' },
        { target: FRIEND, data: '0x', value: 7n, operation: 'call' },
      ],
    });
  });

  it('does not count the value of a DelegateCall, which sends nothing', () => {
    expect(decodeMulticall(multiSend({ value: 7n, operation: 1 }))!.totalValue).toBe(0n);
  });

  it.each([
    ['a head that is cut off', pack({}).slice(0, -2)],
    ['calldata that is cut off', pack({ data: transfer(FRIEND, 5n) }).slice(0, -2)],
    ['bytes after the last call', `${pack({})}00`],
    ['a length beyond any calldata', `${pack({}).slice(0, -64)}${'f'.repeat(64)}`],
    ['an operation that does not exist', pack({ operation: 2 })],
  ])('refuses %s', (_, packed) => {
    expect(() => decodeMulticall(send(packed))).toThrow('Malformed multiSend batch at call');
  });

  it('refuses a batch that is too long to analyze in full', () => {
    const calls = Array.from({ length: MAX_MULTICALL_CALLS + 1 }, () => ({}));
    expect(decodeMulticall(multiSend(...calls.slice(1)))!.calls).toHaveLength(256);
    expect(() => decodeMulticall(multiSend(...calls))).toThrow('more than 256 calls');
  });
});

describe('Safe batches', () => {
  it('finds an approval hidden behind a harmless transfer', () => {
    const r = report(
      exec(multiSend({ data: transfer(FRIEND, 5n) }, { data: approve(DRAINER, MAX) }))
    );
    expect(r.risks).toEqual([
      'unlimited_approval',
      'phishing_spender',
      'multicall_batched_grant',
      'safe_hidden_grant',
    ]);
    expect(r.unchecked).toEqual([]);
    expect(r.listedAddresses[0]?.path).toBe('innerReport.calls[1].report.spender');
    const text = formatPlainTextReport(r).join('\n');
    expect(text).toContain(`Call [1] target=${TOKEN}: erc20_approve`);
  });

  it('does not warn about the DelegateCall that runs the batch', () => {
    const r = report(exec(multiSend({ data: transfer(FRIEND, 5n) })));
    expect(r.risks).toEqual([]);
    expect(MULTI_SEND_CONTRACTS.has(MULTI_SEND)).toBe(true);
  });

  it('still warns when the batch contract is not one of Safe’s own', () => {
    const batch = multiSend({ data: transfer(FRIEND, 5n) });
    expect(report(exec(batch, COPYCAT)).risks).toContain('safe_delegatecall');
  });

  it('still warns when that contract is called for anything else', () => {
    const r = report(exec(transfer(FRIEND, 5n)));
    expect(r.risks).toContain('safe_delegatecall');
  });

  it('warns about a DelegateCall inside the batch', () => {
    const r = report(
      exec(multiSend({ to: DRAINER, data: '0x12345678', operation: 1 }))
    );
    expect(r.risks).toEqual(
      expect.arrayContaining(['safe_delegatecall', 'phishing_spender', 'unchecked_call'])
    );
    expect(r.unchecked).toEqual([
      { path: 'inner.call[0]', reason: 'not_decoded', target: DRAINER, selector: '0x12345678' },
    ]);
    expect(formatPlainTextReport(r).join('\n')).toContain(`target=${DRAINER} delegatecall`);
  });

  it('does not call a broken batch clean', () => {
    const r = report(exec(send(`${pack({ data: approve(DRAINER, MAX) })}00`)));
    expect(r.risks).toContain('unchecked_call');
  });

  it('checks who gets plain ETH', () => {
    const r = report(exec(multiSend({ to: DRAINER, value: 1n })));
    expect(r.risks).toContain('phishing_spender');
  });
});
