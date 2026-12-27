import { describe, it, expect } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import { runCli, runCliJson } from './runCli';
import { PHISHING_SPENDER_RISK } from '../../src';

const USDC: Hex = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const WETH: Hex = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const OTHER: Hex = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const PHISHING: Hex = '0xbad0000000000000000000000000000000000001';
const DEADLINE = 1_900_000_000n;

const ABI = parseAbi([
  'function addLiquidity(address tokenA, address tokenB, uint256 amountADesired, uint256 amountBDesired, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)',
  'function removeLiquidityETH(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
]);

function addLiquidity(to: Hex): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName: 'addLiquidity',
    args: [USDC, WETH, 10n, 9n, 9n, 8n, to, DEADLINE],
  });
}

function removeLiquidityETH(to: Hex): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName: 'removeLiquidityETH',
    args: [USDC, 10n, 9n, 8n, to, DEADLINE],
  });
}

describe('CLI e2e: Uniswap V2 liquidity', () => {
  it('prints addLiquidity pair tokens and a normal recipient', () => {
    const { status, stdout, stderr } = runCli([addLiquidity(OTHER)]);
    expect(status).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain(
      'Detected: Uniswap V2 router addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)'
    );
    expect(stdout).toContain('Action: add liquidity');
    expect(stdout).toContain(`Recipient: ${OTHER}`);
    expect(stdout).toContain(`Token A: ${USDC} (USD Coin (token))`);
    expect(stdout).toContain(`Token B: ${WETH} (Wrapped Ether (token))`);
    expect(stdout).not.toMatch(/^Risks:/m);
  });

  it('flags a phishing-listed LP recipient on addLiquidity', () => {
    const { status, stdout, stderr } = runCli([addLiquidity(PHISHING)]);
    expect(status).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain(`Recipient: ${PHISHING}`);
    expect(stdout).toMatch(new RegExp(`^Risks: ${PHISHING_SPENDER_RISK}$`, 'm'));
    expect(stdout).toMatch(/^Severity: high$/m);
  });

  it('emits JSON for removeLiquidityETH with action and ETH out', () => {
    const report = runCliJson([removeLiquidityETH(OTHER)]);
    expect(report.type).toBe('uniswap_v2');
    expect(report.payload.variant).toBe('removeLiquidityETH');
    expect(report.payload.action).toBe('remove_liquidity');
    expect(report.payload.tokenOutIsEth).toBe(true);
    expect(report.payload.liquidity).toBe('10');
    expect(report.payload.to).toBe(OTHER);
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
  });

  it('renders HTML that names the liquidity action without scripts', () => {
    const { status, stdout } = runCli(['--html', addLiquidity(PHISHING)]);
    expect(status).toBe(0);
    expect(stdout.startsWith('<!doctype html>')).toBe(true);
    expect(stdout).toContain('<code>uniswap_v2</code>');
    expect(stdout).toContain('<th>action</th><td>add liquidity</td>');
    expect(stdout).toContain(PHISHING_SPENDER_RISK);
    expect(stdout).not.toMatch(/<script/i);
  });
});
