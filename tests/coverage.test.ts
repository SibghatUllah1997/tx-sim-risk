import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import {
  MULTICALL_DEPTH_LIMIT_RISK,
  UNCHECKED_CALL_RISK,
  UNLIMITED_APPROVAL_RISK,
  formatReportFooter,
  generateJsonReport,
  isValidReport,
  renderHtmlBatch,
  renderHtmlReport,
  withoutRisks,
} from '../src';

const TOKEN: Hex = '0xcccccccccccccccccccccccccccccccccccccccc';
const SAFE: Hex = '0x5555555555555555555555555555555555555555';
const OTHER: Hex = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';
const SIG: Hex = `0x${'ab'.repeat(65)}`;
const MAX_UINT256 = (1n << 256n) - 1n;

const ABI = parseAbi([
  'function approve(address spender, uint256 value)',
  'function transfer(address to, uint256 value)',
  'function enableModule(address module)',
  'function transferOwnership(address newOwner)',
  'function multicall(bytes[] data)',
  'function aggregate3((address target, bool allowFailure, bytes callData)[] calls)',
  'function execute(address dest, uint256 value, bytes func)',
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
  'function handleOps((address sender, uint256 nonce, bytes initCode, bytes callData, uint256 callGasLimit, uint256 verificationGasLimit, uint256 preVerificationGas, uint256 maxFeePerGas, uint256 maxPriorityFeePerGas, bytes paymasterAndData, bytes signature)[] ops, address beneficiary)',
]);

const approveMax = encodeFunctionData({
  abi: ABI,
  functionName: 'approve',
  args: [OTHER, MAX_UINT256],
});
const transfer = encodeFunctionData({
  abi: ABI,
  functionName: 'transfer',
  args: [OTHER, 5n],
});
const enableModule = encodeFunctionData({
  abi: ABI,
  functionName: 'enableModule',
  args: [OTHER],
});
const transferOwnership = encodeFunctionData({
  abi: ABI,
  functionName: 'transferOwnership',
  args: [OTHER],
});

function multicall(...calls: Hex[]): Hex {
  return encodeFunctionData({ abi: ABI, functionName: 'multicall', args: [calls] });
}

function safe(to: Hex, data: Hex): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName: 'execTransaction',
    args: [to, 0n, data, 0, 0n, 0n, 0n, ZERO, ZERO, SIG],
  });
}

function handleOps(callData: Hex): Hex {
  const op = {
    sender: SAFE,
    nonce: 0n,
    initCode: '0x' as Hex,
    callData,
    callGasLimit: 1n,
    verificationGasLimit: 1n,
    preVerificationGas: 1n,
    maxFeePerGas: 1n,
    maxPriorityFeePerGas: 1n,
    paymasterAndData: '0x' as Hex,
    signature: SIG,
  };
  return encodeFunctionData({ abi: ABI, functionName: 'handleOps', args: [[op], OTHER] });
}

describe('calls nobody decoded', () => {
  it('does not call a Safe that enables a module clean', () => {
    const report = generateJsonReport(safe(SAFE, enableModule))!;
    expect(report.risks).toEqual([UNCHECKED_CALL_RISK]);
    expect(report.severity).toBe('warn');
    expect(report.unchecked).toEqual([
      { path: 'inner', reason: 'not_decoded', target: SAFE, selector: '0x610b5925' },
    ]);
    expect(isValidReport(report)).toBe(true);
  });

  it('points at the call inside a batch and keeps the other findings', () => {
    const report = generateJsonReport(multicall(transfer, transferOwnership, approveMax))!;
    expect(report.risks).toContain(UNLIMITED_APPROVAL_RISK);
    expect(report.risks).toContain(UNCHECKED_CALL_RISK);
    expect(report.unchecked.map((item) => item.path)).toEqual(['call[1]']);
  });

  it('carries the full path up through nested wrappers', () => {
    const batch = encodeFunctionData({
      abi: ABI,
      functionName: 'aggregate3',
      args: [[
        { target: TOKEN, allowFailure: false, callData: transfer },
        { target: SAFE, allowFailure: false, callData: safe(TOKEN, transferOwnership) },
      ]],
    });
    const report = generateJsonReport(batch)!;
    expect(report.unchecked).toEqual([
      { path: 'call[1].inner', reason: 'not_decoded', target: TOKEN, selector: '0xf2fde38b' },
    ]);
  });

  it('flags account calldata it cannot unwrap in a UserOperation', () => {
    expect(generateJsonReport(handleOps('0xdeadbeef00'))!.risks).toContain(UNCHECKED_CALL_RISK);
    const known = encodeFunctionData({
      abi: ABI,
      functionName: 'execute',
      args: [TOKEN, 0n, transfer],
    });
    const report = generateJsonReport(handleOps(known))!;
    expect(report.unchecked).toEqual([]);
    expect(report.risks).toEqual([]);
    expect(isValidReport(report)).toBe(true);
  });

  it('stays quiet when every inner call was decoded or empty', () => {
    expect(generateJsonReport(multicall(transfer, '0x'))!.unchecked).toEqual([]);
    expect(generateJsonReport(safe(TOKEN, '0x'))!.unchecked).toEqual([]);
    expect(generateJsonReport(transfer)!.unchecked).toEqual([]);
  });
});

describe('the nesting limit', () => {
  it('is reported for Safes, not only for multicalls', () => {
    let data = approveMax;
    for (let i = 0; i < 3; i++) data = safe(TOKEN, data);
    expect(generateJsonReport(data)!.risks).toContain(UNLIMITED_APPROVAL_RISK);

    const report = generateJsonReport(safe(TOKEN, data))!;
    expect(report.risks).toContain(MULTICALL_DEPTH_LIMIT_RISK);
    expect(report.unchecked).toEqual([
      { path: 'inner.inner.inner.inner', reason: 'too_deep', target: TOKEN, selector: '0x095ea7b3' },
    ]);
  });

  it('is reported when multicalls and a Safe are mixed', () => {
    const data = multicall(multicall(multicall(safe(TOKEN, approveMax))));
    expect(generateJsonReport(data)!.risks).toContain(MULTICALL_DEPTH_LIMIT_RISK);
  });
});

describe('showing unchecked calls', () => {
  const report = generateJsonReport(safe(SAFE, enableModule))!;

  it('prints them in the text and HTML reports', () => {
    const line = `inner to ${SAFE} (0x610b5925): no decoder for it`;
    expect(formatReportFooter(report)).toContain(`Not checked: ${line}`);
    expect(renderHtmlReport(report)).toContain(line);
    expect(renderHtmlBatch([report])).toContain(line);
  });

  it('keeps the list when the risk id is ignored', () => {
    const trimmed = withoutRisks(report, [UNCHECKED_CALL_RISK]);
    expect(trimmed.risks).toEqual([]);
    expect(trimmed.unchecked).toHaveLength(1);
  });
});
