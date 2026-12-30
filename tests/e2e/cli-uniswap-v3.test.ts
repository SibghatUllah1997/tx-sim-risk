import { describe, it, expect } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import { runCli, runCliJson } from './runCli';
import {
  PHISHING_SPENDER_RISK,
  UNISWAP_V3_SIGNATURES,
  UNISWAP_V3_ZERO_MIN_OUTPUT_RISK,
} from '../../src';

const USDC: Hex = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const WETH: Hex = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const DAI: Hex = '0x6b175474e89094c44da98b954eedeac495271d0f';
const OTHER: Hex = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const PHISHING: Hex = '0xbad0000000000000000000000000000000000001';
const DEADLINE = 1_900_000_000n;

const ABI = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum) params)',
]);

const PAYMENT_ABI = parseAbi([
  'function unwrapWETH9(uint256 amountMinimum, address recipient)',
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'function multicall(bytes[] data)',
]);

function packedPath(tokens: readonly Hex[], fees: readonly number[]): Hex {
  let hex = tokens[0]!.slice(2);
  for (let i = 0; i < fees.length; i++) {
    hex += fees[i]!.toString(16).padStart(6, '0');
    hex += tokens[i + 1]!.slice(2);
  }
  return `0x${hex.toLowerCase()}`;
}

function exactInputSingle(recipient: Hex, amountOutMinimum = 9n): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName: 'exactInputSingle',
    args: [
      {
        tokenIn: USDC,
        tokenOut: WETH,
        fee: 3000,
        recipient,
        deadline: DEADLINE,
        amountIn: 10n,
        amountOutMinimum,
        sqrtPriceLimitX96: 0n,
      },
    ],
  });
}

function exactInput(recipient: Hex): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName: 'exactInput',
    args: [
      {
        path: packedPath([USDC, WETH, DAI], [3000, 500]),
        recipient,
        deadline: DEADLINE,
        amountIn: 10n,
        amountOutMinimum: 9n,
      },
    ],
  });
}

describe('CLI e2e: Uniswap V3 swaps', () => {
  it('prints exactInputSingle tokens and a normal recipient', () => {
    const { status, stdout, stderr } = runCli([exactInputSingle(OTHER)]);
    expect(status).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain(
      `Detected: Uniswap V3 SwapRouter ${UNISWAP_V3_SIGNATURES['exactInputSingle:swap_router']}`
    );
    expect(stdout).toContain('Side: exact in');
    expect(stdout).toContain('Pool: single');
    expect(stdout).toContain(`Recipient: ${OTHER}`);
    expect(stdout).toContain(`Token in: ${USDC} (USD Coin (token))`);
    expect(stdout).toContain(`Token out: ${WETH} (Wrapped Ether (token))`);
    expect(stdout).not.toMatch(/^Risks:/m);
  });

  it('warns when amountOutMinimum is zero', () => {
    const { status, stdout, stderr } = runCli([exactInputSingle(OTHER, 0n)]);
    expect(status).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('Minimum output: 0');
    expect(stdout).toMatch(
      new RegExp(`^Risks: ${UNISWAP_V3_ZERO_MIN_OUTPUT_RISK}$`, 'm')
    );
    expect(stdout).toMatch(/^Severity: warn$/m);
  });

  it('flags a phishing-listed swap recipient', () => {
    const { status, stdout, stderr } = runCli([exactInputSingle(PHISHING)]);
    expect(status).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain(`Recipient: ${PHISHING}`);
    expect(stdout).toMatch(new RegExp(`^Risks: ${PHISHING_SPENDER_RISK}$`, 'm'));
    expect(stdout).toMatch(/^Severity: high$/m);
  });

  it('emits JSON for a packed multi-hop exactInput', () => {
    const report = runCliJson([exactInput(OTHER)]);
    expect(report.type).toBe('uniswap_v3');
    expect(report.payload.variant).toBe('exactInput');
    expect(report.payload.isSingle).toBe(false);
    expect(report.payload.path.map((t: { address: string }) => t.address)).toEqual(
      [USDC, WETH, DAI]
    );
    expect(report.payload.fees).toEqual(['3000', '500']);
    expect(report.payload.recipient).toBe(OTHER);
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
  });

  it('renders HTML that names the swap without scripts', () => {
    const { status, stdout } = runCli(['--html', exactInputSingle(PHISHING)]);
    expect(status).toBe(0);
    expect(stdout.startsWith('<!doctype html>')).toBe(true);
    expect(stdout).toContain('<code>uniswap_v3</code>');
    expect(stdout).toContain('<th>side</th><td>exact in</td>');
    expect(stdout).toContain(PHISHING_SPENDER_RISK);
    expect(stdout).not.toMatch(/<script/i);
  });

  it('prints unwrapWETH9 and flags a phishing recipient', () => {
    const unwrap = encodeFunctionData({
      abi: PAYMENT_ABI,
      functionName: 'unwrapWETH9',
      args: [9n, PHISHING],
    });
    const { status, stdout, stderr } = runCli([unwrap]);
    expect(status).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain(
      `Detected: Uniswap V3 SwapRouter02 ${UNISWAP_V3_SIGNATURES['unwrapWETH9:swap_router_02']}`
    );
    expect(stdout).toContain('Action: unwrap WETH');
    expect(stdout).toMatch(new RegExp(`^Risks: ${PHISHING_SPENDER_RISK}$`, 'm'));
  });

  it('decodes a SwapRouter02 multicall wrapping a swap and unwrap', () => {
    const swap = encodeFunctionData({
      abi: PAYMENT_ABI,
      functionName: 'exactInputSingle',
      args: [
        {
          tokenIn: USDC,
          tokenOut: WETH,
          fee: 3000,
          recipient: OTHER,
          amountIn: 10n,
          amountOutMinimum: 9n,
          sqrtPriceLimitX96: 0n,
        },
      ],
    });
    const unwrap = encodeFunctionData({
      abi: PAYMENT_ABI,
      functionName: 'unwrapWETH9',
      args: [9n, OTHER],
    });
    const batch = encodeFunctionData({
      abi: PAYMENT_ABI,
      functionName: 'multicall',
      args: [[swap, unwrap]],
    });
    const report = runCliJson([batch]);
    expect(report.type).toBe('multicall');
    expect(report.payload.calls).toHaveLength(2);
    expect(report.payload.calls[0].report.type).toBe('uniswap_v3');
    expect(report.payload.calls[0].report.payload.action).toBe('swap');
    expect(report.payload.calls[1].report.type).toBe('uniswap_v3');
    expect(report.payload.calls[1].report.payload.action).toBe('unwrap_weth');
    expect(report.risks).toEqual([]);
    expect(report.unchecked).toEqual([]);
  });
});
