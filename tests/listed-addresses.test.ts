import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, serializeTransaction, type Hex } from 'viem';
import {
  BLOCKLISTED_SPENDER_RISK,
  PHISHING_SPENDER_RISK,
  UNCHECKED_CALL_RISK,
  formatPlainTextReport,
  generateJsonReport,
  generateJsonReportFromAny,
  isValidReport,
  parseAddressLists,
  renderHtmlReport,
  type JsonReport,
} from '../src';

const DRAINER: Hex = '0xbad0000000000000000000000000000000000001';
const TOKEN: Hex = '0xcccccccccccccccccccccccccccccccccccccccc';
const SAFE: Hex = '0x5555555555555555555555555555555555555555';
const FRIEND: Hex = '0x4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b4b';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';

const ABI = parseAbi([
  'function approve(address spender, uint256 value)',
  'function transfer(address to, uint256 value)',
  'function transferFrom(address from, address to, uint256 value)',
  'function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] values, bytes data)',
  'function setApprovalForAll(address operator, bool approved)',
  'function decreaseAllowance(address spender, uint256 subtractedValue)',
  'function claimRewards()',
  'function aggregate3((address target, bool allowFailure, bytes callData)[] calls)',
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
]);

const transfer = (to: Hex, value = 5n): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'transfer', args: [to, value] });
const approve = (to: Hex, value: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'approve', args: [to, value] });
const claim = encodeFunctionData({ abi: ABI, functionName: 'claimRewards' });

function aggregate(...calls: [Hex, Hex][]): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName: 'aggregate3',
    args: [calls.map(([target, callData]) => ({ target, allowFailure: false, callData }))],
  });
}

function safe(to: Hex, data: Hex): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName: 'execTransaction',
    args: [to, 0n, data, 0, 0n, 0n, 0n, ZERO, ZERO, `0x${'ab'.repeat(65)}`],
  });
}

function tx(to: Hex | undefined, data: Hex, value = 0n): Hex {
  return serializeTransaction({
    type: 'eip1559',
    chainId: 1,
    nonce: 2,
    gas: 60_000n,
    maxPriorityFeePerGas: 1n,
    maxFeePerGas: 2n,
    to,
    value,
    data,
  });
}

function report(data: string, options?: Parameters<typeof generateJsonReport>[1]): JsonReport {
  const out = generateJsonReportFromAny(data, options);
  if (!out) throw new Error('not decoded');
  expect(isValidReport(out)).toBe(true);
  return out;
}

const paths = (r: JsonReport): string[] => r.listedAddresses.map((item) => item.path);

describe('recipients on the phishing list', () => {
  it('flags an ERC-20 transfer', () => {
    const r = report(transfer(DRAINER));
    expect(r.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(r.severity).toBe('high');
    expect(r.listedAddresses).toEqual([
      { path: 'to', address: DRAINER, list: 'phishing', label: 'seed_drainer_primary' },
    ]);
  });

  it('flags transferFrom and batch transfers, which have no rule of their own', () => {
    const from = encodeFunctionData({
      abi: ABI,
      functionName: 'transferFrom',
      args: [FRIEND, DRAINER, 1n],
    });
    const batch = encodeFunctionData({
      abi: ABI,
      functionName: 'safeBatchTransferFrom',
      args: [FRIEND, DRAINER, [1n], [1n], '0x'],
    });
    expect(report(from).risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report(batch).risks).toContain(PHISHING_SPENDER_RISK);
    expect(paths(report(from))).toEqual(['args[1].value']);
  });

  it('matches the block list too and keeps its label', () => {
    const lists = parseAddressLists({ block: [{ address: FRIEND, label: 'old-vault' }] });
    const r = report(transfer(FRIEND), { lists });
    expect(r.risks).toEqual([BLOCKLISTED_SPENDER_RISK]);
    expect(r.listedAddresses[0]?.label).toBe('old-vault');
  });

  it('says nothing about other addresses', () => {
    const r = report(tx(TOKEN, transfer(FRIEND)));
    expect(r.risks).toEqual([]);
    expect(r.listedAddresses).toEqual([]);
  });
});

describe('call targets on the phishing list', () => {
  it('checks where a raw transaction is sent', () => {
    const r = report(tx(DRAINER, transfer(FRIEND)));
    expect(r.type).toBe('erc20_transfer');
    expect(r.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(paths(r)).toEqual(['transaction.to']);
    expect(report(transfer(FRIEND)).risks).toEqual([]);
  });

  it('checks the target of a call inside a batch, even one it cannot decode', () => {
    const r = report(aggregate([TOKEN, transfer(FRIEND)], [DRAINER, claim]));
    expect(r.risks).toEqual([UNCHECKED_CALL_RISK, PHISHING_SPENDER_RISK]);
    expect(paths(r)).toEqual(['calls[1].target']);
  });

  it('gives the path through nested wrappers', () => {
    const r = report(safe(SAFE, aggregate([TOKEN, transfer(DRAINER)])));
    expect(r.risks).toContain(PHISHING_SPENDER_RISK);
    expect(paths(r)).toEqual(['innerReport.calls[0].report.to']);
  });
});

describe('taking access away from a listed address', () => {
  const revokes: [string, Hex][] = [
    ['approve(0)', approve(DRAINER, 0n)],
    [
      'setApprovalForAll(false)',
      encodeFunctionData({
        abi: ABI,
        functionName: 'setApprovalForAll',
        args: [DRAINER, false],
      }),
    ],
    [
      'decreaseAllowance',
      encodeFunctionData({ abi: ABI, functionName: 'decreaseAllowance', args: [DRAINER, 9n] }),
    ],
  ];

  it.each(revokes)('%s stays clean on its own and in a batch', (_name, data) => {
    expect(report(data).risks).toEqual([]);
    expect(report(tx(TOKEN, data)).risks).toEqual([]);
    expect(report(aggregate([TOKEN, data])).listedAddresses).toEqual([]);
  });
});

describe('a raw transaction nobody can decode', () => {
  it('still shows the target, value, and selector', () => {
    const r = report(tx(DRAINER, claim, 7n));
    expect(r.type).toBe('unknown_call');
    expect(r.payload).toEqual({
      txType: 'eip1559',
      chainId: '1',
      to: DRAINER,
      value: '7',
      selector: claim.slice(0, 10),
      data: claim,
      targetKind: 'unknown',
      targetLabel: null,
    });
    expect(r.risks).toEqual([UNCHECKED_CALL_RISK, PHISHING_SPENDER_RISK]);
    expect(r.unchecked).toEqual([
      {
        path: 'transaction',
        reason: 'not_decoded',
        target: DRAINER,
        selector: claim.slice(0, 10),
      },
    ]);
    expect(paths(r)).toEqual(['to']);
    expect(r.simulation.notes).toEqual([`Sends 7 wei of native ETH to ${DRAINER}.`]);
  });

  it('covers a known selector with broken arguments', () => {
    const r = report(tx(TOKEN, approve(FRIEND, 1n).slice(0, 40) as Hex));
    expect(r.type).toBe('unknown_call');
    expect(r.risks).toEqual([UNCHECKED_CALL_RISK]);
  });

  it('describes a contract creation without guessing a selector', () => {
    const r = report(tx(undefined, '0x6080604052600080fd'));
    expect(r.type).toBe('unknown_call');
    if (r.type !== 'unknown_call') return;
    expect(r.payload.to).toBeNull();
    expect(r.payload.selector).toBeNull();
    expect(formatPlainTextReport(r)[0]).toBe('Detected: contract creation (eip1559 tx)');
  });

  it('leaves bare unknown calldata undecoded, since there is no target to show', () => {
    expect(generateJsonReportFromAny(claim)).toBeNull();
  });
});

describe('listed addresses in the text and HTML output', () => {
  it('prints where the address sits', () => {
    const r = report(aggregate([DRAINER, claim]));
    const line = `calls[0].target ${DRAINER}: phishing list (seed_drainer_primary)`;
    expect(formatPlainTextReport(r)).toContain(`Listed address: ${line}`);
    expect(renderHtmlReport(r)).toContain(`<li>${line}</li>`);
  });
});
