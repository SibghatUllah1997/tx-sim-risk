import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import {
  PHISHING_SPENDER_RISK,
  UNISWAP_V2_SIGNATURES,
  UNISWAP_V2_ZERO_MIN_OUTPUT_RISK,
  formatDetectedHeader,
  formatReportFooter,
  renderHtmlReport,
  generateJsonReport,
  isValidReport,
} from '../src';

const WETH: Hex = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const USDC: Hex = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const DAI: Hex = '0x6b175474e89094c44da98b954eedeac495271d0f';
const ME: Hex = '0x3333333333333333333333333333333333333333';
const OTHER: Hex = '0x4444444444444444444444444444444444444444';
const PHISHING: Hex = '0xbad0000000000000000000000000000000000001';
const DEADLINE = 1_900_000_000n;

const PERMIT_R: Hex = `0x${'11'.repeat(32)}`;
const PERMIT_S: Hex = `0x${'22'.repeat(32)}`;

const ABI = parseAbi([
  'function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapTokensForExactTokens(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)',
  'function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function addLiquidity(address tokenA, address tokenB, uint256 amountADesired, uint256 amountBDesired, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)',
  'function addLiquidityETH(address token, uint256 amountTokenDesired, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
  'function removeLiquidity(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)',
  'function removeLiquidityETH(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
  'function removeLiquidityWithPermit(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s)',
  'function removeLiquidityETHSupportingFeeOnTransferTokens(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
]);

function encode(functionName: string, args: unknown[]): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName,
    args,
  } as Parameters<typeof encodeFunctionData>[0]);
}

describe('uniswap v2 reports', () => {
  it('reports an exact-in token swap with path labels', () => {
    const report = generateJsonReport(
      encode('swapExactTokensForTokens', [
        1_000n,
        900n,
        [USDC, WETH],
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('uniswap_v2');
    if (report.type !== 'uniswap_v2') return;
    expect(report.payload.variant).toBe('swapExactTokensForTokens');
    expect(report.payload.action).toBe('swap');
    expect(report.payload.signature).toBe(
      UNISWAP_V2_SIGNATURES.swapExactTokensForTokens
    );
    expect(report.payload.side).toBe('exact_in');
    expect(report.payload.usesPermit).toBe(false);
    expect(report.payload.tokenA).toBeNull();
    expect(report.payload.tokenB).toBeNull();
    expect(report.payload.liquidity).toBeNull();
    expect(report.payload.tokenInIsEth).toBe(false);
    expect(report.payload.tokenOutIsEth).toBe(false);
    expect(report.payload.supportsFeeOnTransfer).toBe(false);
    expect(report.payload.amountIn).toBe('1000');
    expect(report.payload.amountOutMin).toBe('900');
    expect(report.payload.amountOut).toBeNull();
    expect(report.payload.amountInMax).toBeNull();
    expect(report.payload.path.map((t) => t.address)).toEqual([USDC, WETH]);
    expect(report.payload.path[0].label?.name).toBe('USD Coin');
    expect(report.payload.path[1].label?.name).toBe('Wrapped Ether');
    expect(report.payload.to).toBe(OTHER);
    expect(report.payload.deadline).toBe(DEADLINE.toString());
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
    expect(
      report.simulation.notes.some((n) => /Uniswap V2 router/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('reports an exact-out token swap', () => {
    const report = generateJsonReport(
      encode('swapTokensForExactTokens', [50n, 80n, [DAI, USDC], ME, DEADLINE])
    )!;
    expect(report.type).toBe('uniswap_v2');
    if (report.type !== 'uniswap_v2') return;
    expect(report.payload.side).toBe('exact_out');
    expect(report.payload.amountOut).toBe('50');
    expect(report.payload.amountInMax).toBe('80');
    expect(report.payload.amountIn).toBeNull();
    expect(report.payload.amountOutMin).toBeNull();
    expect(
      report.simulation.notes.some((n) => /buys a fixed output/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('reports exact-in ETH for tokens and tokens for ETH', () => {
    const ethIn = generateJsonReport(
      encode('swapExactETHForTokens', [7n, [WETH, USDC], OTHER, DEADLINE])
    )!;
    expect(ethIn.type).toBe('uniswap_v2');
    if (ethIn.type !== 'uniswap_v2') return;
    expect(ethIn.payload.tokenInIsEth).toBe(true);
    expect(ethIn.payload.amountIn).toBeNull();
    expect(ethIn.payload.amountOutMin).toBe('7');
    expect(isValidReport(ethIn)).toBe(true);

    const ethOut = generateJsonReport(
      encode('swapExactTokensForETH', [100n, 1n, [DAI, WETH], ME, DEADLINE])
    )!;
    expect(ethOut.type).toBe('uniswap_v2');
    if (ethOut.type !== 'uniswap_v2') return;
    expect(ethOut.payload.tokenOutIsEth).toBe(true);
    expect(ethOut.payload.amountIn).toBe('100');
    expect(isValidReport(ethOut)).toBe(true);
  });

  it('marks a fee-on-transfer dump to ETH', () => {
    const report = generateJsonReport(
      encode('swapExactTokensForETHSupportingFeeOnTransferTokens', [
        11n,
        2n,
        [DAI, WETH],
        ME,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('uniswap_v2');
    if (report.type !== 'uniswap_v2') return;
    expect(report.payload.supportsFeeOnTransfer).toBe(true);
    expect(report.payload.tokenOutIsEth).toBe(true);
    expect(report.payload.signature).toBe(
      UNISWAP_V2_SIGNATURES.swapExactTokensForETHSupportingFeeOnTransferTokens
    );
    expect(isValidReport(report)).toBe(true);
  });

  it('lists router fields in the text header', () => {
    const report = generateJsonReport(
      encode('swapExactETHForTokens', [7n, [WETH, USDC], OTHER, DEADLINE])
    )!;
    expect(report.type).toBe('uniswap_v2');
    if (report.type !== 'uniswap_v2') return;
    expect(formatDetectedHeader(report)).toEqual([
      `Detected: Uniswap V2 router ${UNISWAP_V2_SIGNATURES.swapExactETHForTokens}`,
      'Side: exact in',
      'Pays: native ETH',
      'Path: 2 tokens',
      `Recipient: ${OTHER}`,
    ]);
  });

  it('prints path, recipient and limits in the footer', () => {
    const report = generateJsonReport(
      encode('swapExactTokensForTokens', [
        1_000n,
        900n,
        [USDC, WETH],
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(formatReportFooter(report)).toEqual(
      expect.arrayContaining([
        `Path [0] ${USDC} (USD Coin (token))`,
        `Path [1] ${WETH} (Wrapped Ether (token))`,
        `Recipient: ${OTHER}`,
        'Amount in: 1000',
        'Minimum output: 900',
        `Deadline: ${DEADLINE}`,
      ])
    );
  });

  it('renders the swap in the HTML table without raw markup', () => {
    const report = generateJsonReport(
      encode('swapExactTokensForTokens', [
        10n,
        9n,
        [USDC, WETH],
        OTHER,
        DEADLINE,
      ])
    )!;
    const html = renderHtmlReport(report);
    expect(html).toContain('<code>uniswap_v2</code>');
    expect(html).toContain('<th>side</th><td>exact in</td>');
    expect(html).toContain(`<th>path 0</th><td>${USDC} (USD Coin)</td>`);
    expect(html).toContain(`<th>recipient</th><td>${OTHER}</td>`);
    expect(html).toContain('<th>minimum output</th><td>9</td>');
    expect(html).not.toContain('<script');
  });

  it('warns when an exact-in swap accepts any output', () => {
    const report = generateJsonReport(
      encode('swapExactTokensForETH', [100n, 0n, [DAI, WETH], ME, DEADLINE])
    )!;
    expect(report.type).toBe('uniswap_v2');
    expect(report.risks).toEqual([UNISWAP_V2_ZERO_MIN_OUTPUT_RISK]);
    expect(report.severity).toBe('warn');
    expect(report.riskDetails[0].id).toBe(UNISWAP_V2_ZERO_MIN_OUTPUT_RISK);
    expect(isValidReport(report)).toBe(true);
  });

  it('warns when exact-in ETH for tokens has a zero floor', () => {
    const report = generateJsonReport(
      encode('swapExactETHForTokens', [0n, [WETH, USDC], ME, DEADLINE])
    )!;
    expect(report.risks).toEqual([UNISWAP_V2_ZERO_MIN_OUTPUT_RISK]);
    expect(report.severity).toBe('warn');
  });

  it('stays quiet for exact-out swaps and exact-in swaps with a floor', () => {
    const floor = generateJsonReport(
      encode('swapExactTokensForETH', [100n, 1n, [DAI, WETH], ME, DEADLINE])
    )!;
    expect(floor.risks).toEqual([]);
    const exactOut = generateJsonReport(
      encode('swapTokensForExactTokens', [0n, 80n, [DAI, USDC], ME, DEADLINE])
    )!;
    expect(exactOut.risks).toEqual([]);
    expect(exactOut.severity).toBe('info');
  });

  it('flags a phishing-listed recipient', () => {
    const report = generateJsonReport(
      encode('swapExactTokensForTokens', [
        10n,
        9n,
        [USDC, WETH],
        PHISHING,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('uniswap_v2');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing-listed recipient next to a zero floor', () => {
    const report = generateJsonReport(
      encode('swapExactTokensForETH', [100n, 0n, [DAI, WETH], PHISHING, DEADLINE])
    )!;
    expect(report.risks).toEqual([
      PHISHING_SPENDER_RISK,
      UNISWAP_V2_ZERO_MIN_OUTPUT_RISK,
    ]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });
});

describe('uniswap v2 liquidity reports', () => {
  it('reports addLiquidity with pair labels and deposit limits', () => {
    const report = generateJsonReport(
      encode('addLiquidity', [
        USDC,
        DAI,
        1_000n,
        900n,
        990n,
        880n,
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('uniswap_v2');
    if (report.type !== 'uniswap_v2') return;
    expect(report.payload.variant).toBe('addLiquidity');
    expect(report.payload.action).toBe('add_liquidity');
    expect(report.payload.side).toBeNull();
    expect(report.payload.signature).toBe(UNISWAP_V2_SIGNATURES.addLiquidity);
    expect(report.payload.path).toEqual([]);
    expect(report.payload.tokenA?.address).toBe(USDC);
    expect(report.payload.tokenA?.label?.name).toBe('USD Coin');
    expect(report.payload.tokenB?.address).toBe(DAI);
    expect(report.payload.tokenB?.label?.name).toBe('Dai Stablecoin');
    expect(report.payload.amountADesired).toBe('1000');
    expect(report.payload.amountBDesired).toBe('900');
    expect(report.payload.amountAMin).toBe('990');
    expect(report.payload.amountBMin).toBe('880');
    expect(report.payload.liquidity).toBeNull();
    expect(report.payload.to).toBe(OTHER);
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
    expect(
      report.simulation.notes.some((n) => /deposits .* Uniswap V2 pair/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('reports addLiquidityETH as a native-ETH deposit', () => {
    const report = generateJsonReport(
      encode('addLiquidityETH', [USDC, 50n, 45n, 1n, ME, DEADLINE])
    )!;
    expect(report.type).toBe('uniswap_v2');
    if (report.type !== 'uniswap_v2') return;
    expect(report.payload.action).toBe('add_liquidity');
    expect(report.payload.tokenInIsEth).toBe(true);
    expect(report.payload.tokenA?.address).toBe(USDC);
    expect(report.payload.tokenB).toBeNull();
    expect(report.payload.amountADesired).toBe('50');
    expect(report.payload.amountBMin).toBe('1');
    expect(
      report.simulation.notes.some((n) => /native ETH/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('reports removeLiquidity and the ETH / permit / fee-on-transfer variants', () => {
    const remove = generateJsonReport(
      encode('removeLiquidity', [DAI, USDC, 100n, 40n, 30n, OTHER, DEADLINE])
    )!;
    expect(remove.type).toBe('uniswap_v2');
    if (remove.type !== 'uniswap_v2') return;
    expect(remove.payload.action).toBe('remove_liquidity');
    expect(remove.payload.liquidity).toBe('100');
    expect(remove.payload.amountAMin).toBe('40');
    expect(remove.payload.usesPermit).toBe(false);
    expect(
      remove.simulation.notes.some((n) => /burns LP tokens/.test(n))
    ).toBe(true);
    expect(isValidReport(remove)).toBe(true);

    const eth = generateJsonReport(
      encode('removeLiquidityETH', [USDC, 80n, 10n, 2n, ME, DEADLINE])
    )!;
    expect(eth.type).toBe('uniswap_v2');
    if (eth.type !== 'uniswap_v2') return;
    expect(eth.payload.tokenOutIsEth).toBe(true);
    expect(eth.payload.liquidity).toBe('80');
    expect(isValidReport(eth)).toBe(true);

    const permit = generateJsonReport(
      encode('removeLiquidityWithPermit', [
        USDC,
        DAI,
        12n,
        5n,
        6n,
        OTHER,
        DEADLINE,
        true,
        27,
        PERMIT_R,
        PERMIT_S,
      ])
    )!;
    expect(permit.type).toBe('uniswap_v2');
    if (permit.type !== 'uniswap_v2') return;
    expect(permit.payload.usesPermit).toBe(true);
    expect(permit.payload.approveMax).toBe(true);
    expect(isValidReport(permit)).toBe(true);

    const fee = generateJsonReport(
      encode('removeLiquidityETHSupportingFeeOnTransferTokens', [
        DAI,
        4n,
        1n,
        1n,
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(fee.type).toBe('uniswap_v2');
    if (fee.type !== 'uniswap_v2') return;
    expect(fee.payload.supportsFeeOnTransfer).toBe(true);
    expect(fee.payload.tokenOutIsEth).toBe(true);
    expect(isValidReport(fee)).toBe(true);
  });

  it('lists liquidity fields in the text header and footer', () => {
    const report = generateJsonReport(
      encode('addLiquidityETH', [USDC, 50n, 45n, 1n, OTHER, DEADLINE])
    )!;
    expect(report.type).toBe('uniswap_v2');
    if (report.type !== 'uniswap_v2') return;
    expect(formatDetectedHeader(report)).toEqual([
      `Detected: Uniswap V2 router ${UNISWAP_V2_SIGNATURES.addLiquidityETH}`,
      'Action: add liquidity',
      'Pays: native ETH',
      `Recipient: ${OTHER}`,
    ]);
    expect(formatReportFooter(report)).toEqual(
      expect.arrayContaining([
        `Token A: ${USDC} (USD Coin (token))`,
        `Recipient: ${OTHER}`,
        'Amount A desired: 50',
        'Amount A min: 45',
        'Amount B min: 1',
        `Deadline: ${DEADLINE}`,
      ])
    );
  });

  it('renders a permit remove in the HTML table without raw markup', () => {
    const report = generateJsonReport(
      encode('removeLiquidityWithPermit', [
        USDC,
        DAI,
        12n,
        5n,
        6n,
        OTHER,
        DEADLINE,
        true,
        27,
        PERMIT_R,
        PERMIT_S,
      ])
    )!;
    const html = renderHtmlReport(report);
    expect(html).toContain('<code>uniswap_v2</code>');
    expect(html).toContain('<th>action</th><td>remove liquidity</td>');
    expect(html).toContain('<th>permit</th><td>yes</td>');
    expect(html).toContain('<th>approve max</th><td>yes</td>');
    expect(html).toContain(`<th>token A</th><td>${USDC} (USD Coin)</td>`);
    expect(html).toContain('<th>liquidity</th><td>12</td>');
    expect(html).not.toContain('<script');
  });

  it('flags a phishing-listed addLiquidity recipient', () => {
    const report = generateJsonReport(
      encode('addLiquidity', [
        USDC,
        DAI,
        10n,
        9n,
        9n,
        8n,
        PHISHING,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('uniswap_v2');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing-listed removeLiquidityETH recipient', () => {
    const report = generateJsonReport(
      encode('removeLiquidityETH', [USDC, 80n, 10n, 2n, PHISHING, DEADLINE])
    )!;
    expect(report.type).toBe('uniswap_v2');
    expect(report.payload.action).toBe('remove_liquidity');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing-listed permit remove recipient', () => {
    const report = generateJsonReport(
      encode('removeLiquidityWithPermit', [
        USDC,
        DAI,
        12n,
        5n,
        6n,
        PHISHING,
        DEADLINE,
        true,
        27,
        PERMIT_R,
        PERMIT_S,
      ])
    )!;
    expect(report.type).toBe('uniswap_v2');
    expect(report.payload.usesPermit).toBe(true);
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });
});
