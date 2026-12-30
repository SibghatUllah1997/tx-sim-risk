import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import {
  PHISHING_SPENDER_RISK,
  UNISWAP_V3_SIGNATURES,
  UNISWAP_V3_ZERO_MIN_OUTPUT_RISK,
  WETH9,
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
const FEE_LOW = 500;
const FEE_MID = 3000;

const SWAP_ROUTER_ABI = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum) params)',
  'function exactOutputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum, uint160 sqrtPriceLimitX96) params)',
  'function exactOutput((bytes path, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum) params)',
]);

const SWAP_ROUTER_02_ABI = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'function exactOutput((bytes path, address recipient, uint256 amountOut, uint256 amountInMaximum) params)',
]);

const PAYMENT_ABI = parseAbi([
  'function unwrapWETH9(uint256 amountMinimum, address recipient)',
  'function unwrapWETH9WithFee(uint256 amountMinimum, address recipient, uint256 feeBips, address feeRecipient)',
  'function sweepToken(address token, uint256 amountMinimum, address recipient)',
  'function sweepTokenWithFee(address token, uint256 amountMinimum, address recipient, uint256 feeBips, address feeRecipient)',
  'function refundETH()',
  'function multicall(bytes[] data)',
  'function multicall(uint256 deadline, bytes[] data)',
]);

function encodePayment(functionName: string, args: unknown[] = []): Hex {
  return encodeFunctionData({
    abi: PAYMENT_ABI,
    functionName,
    args,
  } as Parameters<typeof encodeFunctionData>[0]);
}

function encodePath(tokens: readonly Hex[], fees: readonly number[]): Hex {
  let hex = tokens[0]!.slice(2);
  for (let i = 0; i < fees.length; i++) {
    hex += fees[i]!.toString(16).padStart(6, '0');
    hex += tokens[i + 1]!.slice(2);
  }
  return `0x${hex.toLowerCase()}`;
}

function encodeRouter(functionName: string, params: unknown): Hex {
  return encodeFunctionData({
    abi: SWAP_ROUTER_ABI,
    functionName,
    args: [params],
  } as Parameters<typeof encodeFunctionData>[0]);
}

function encodeRouter02(functionName: string, params: unknown): Hex {
  return encodeFunctionData({
    abi: SWAP_ROUTER_02_ABI,
    functionName,
    args: [params],
  } as Parameters<typeof encodeFunctionData>[0]);
}

function exactInputSingle(recipient: Hex, amountOutMinimum = 900n): Hex {
  return encodeRouter('exactInputSingle', {
    tokenIn: USDC,
    tokenOut: WETH,
    fee: FEE_MID,
    recipient,
    deadline: DEADLINE,
    amountIn: 1_000n,
    amountOutMinimum,
    sqrtPriceLimitX96: 0n,
  });
}

describe('uniswap v3 reports', () => {
  it('reports an exactInputSingle with token labels', () => {
    const report = generateJsonReport(exactInputSingle(OTHER))!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(report.payload.variant).toBe('exactInputSingle');
    expect(report.payload.abiFamily).toBe('swap_router');
    expect(report.payload.signature).toBe(
      UNISWAP_V3_SIGNATURES['exactInputSingle:swap_router']
    );
    expect(report.payload.action).toBe('swap');
    expect(report.payload.side).toBe('exact_in');
    expect(report.payload.isSingle).toBe(true);
    expect(report.payload.tokenIn.address).toBe(USDC);
    expect(report.payload.tokenIn.label?.name).toBe('USD Coin');
    expect(report.payload.tokenOut.address).toBe(WETH);
    expect(report.payload.tokenOut.label?.name).toBe('Wrapped Ether');
    expect(report.payload.path.map((t) => t.address)).toEqual([USDC, WETH]);
    expect(report.payload.fees).toEqual(['3000']);
    expect(report.payload.amountIn).toBe('1000');
    expect(report.payload.amountOutMin).toBe('900');
    expect(report.payload.amountOut).toBeNull();
    expect(report.payload.amountInMax).toBeNull();
    expect(report.payload.sqrtPriceLimitX96).toBe('0');
    expect(report.payload.recipient).toBe(OTHER);
    expect(report.payload.deadline).toBe(DEADLINE.toString());
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
    expect(
      report.simulation.notes.some((n) => /Uniswap V3 SwapRouter/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('reports a packed exactInput multi-hop', () => {
    const report = generateJsonReport(
      encodeRouter('exactInput', {
        path: encodePath([USDC, WETH, DAI], [FEE_MID, FEE_LOW]),
        recipient: ME,
        deadline: DEADLINE,
        amountIn: 50n,
        amountOutMinimum: 40n,
      })
    )!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(report.payload.variant).toBe('exactInput');
    expect(report.payload.isSingle).toBe(false);
    expect(report.payload.tokenIn.address).toBe(USDC);
    expect(report.payload.tokenOut.address).toBe(DAI);
    expect(report.payload.path.map((t) => t.address)).toEqual([USDC, WETH, DAI]);
    expect(report.payload.fees).toEqual(['3000', '500']);
    expect(report.payload.sqrtPriceLimitX96).toBeNull();
    expect(isValidReport(report)).toBe(true);
  });

  it('reports an exact-out single and a packed exact-out', () => {
    const single = generateJsonReport(
      encodeRouter('exactOutputSingle', {
        tokenIn: DAI,
        tokenOut: USDC,
        fee: FEE_LOW,
        recipient: ME,
        deadline: DEADLINE,
        amountOut: 12n,
        amountInMaximum: 20n,
        sqrtPriceLimitX96: 1n,
      })
    )!;
    expect(single.type).toBe('uniswap_v3');
    if (single.type !== 'uniswap_v3') return;
    expect(single.payload.side).toBe('exact_out');
    expect(single.payload.amountOut).toBe('12');
    expect(single.payload.amountInMax).toBe('20');
    expect(single.payload.amountIn).toBeNull();
    expect(single.payload.amountOutMin).toBeNull();
    expect(
      single.simulation.notes.some((n) => /buys a fixed output/.test(n))
    ).toBe(true);
    expect(isValidReport(single)).toBe(true);

    const packed = generateJsonReport(
      encodeRouter('exactOutput', {
        path: encodePath([DAI, WETH, USDC], [FEE_MID, FEE_LOW]),
        recipient: OTHER,
        deadline: DEADLINE,
        amountOut: 3n,
        amountInMaximum: 9n,
      })
    )!;
    expect(packed.type).toBe('uniswap_v3');
    if (packed.type !== 'uniswap_v3') return;
    expect(packed.payload.tokenOut.address).toBe(DAI);
    expect(packed.payload.tokenIn.address).toBe(USDC);
    expect(packed.payload.path.map((t) => t.address)).toEqual([DAI, WETH, USDC]);
    expect(isValidReport(packed)).toBe(true);
  });

  it('reports SwapRouter02 exactInputSingle without a deadline', () => {
    const report = generateJsonReport(
      encodeRouter02('exactInputSingle', {
        tokenIn: USDC,
        tokenOut: WETH,
        fee: FEE_MID,
        recipient: OTHER,
        amountIn: 10n,
        amountOutMinimum: 9n,
        sqrtPriceLimitX96: 0n,
      })
    )!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(report.payload.abiFamily).toBe('swap_router_02');
    expect(report.payload.signature).toBe(
      UNISWAP_V3_SIGNATURES['exactInputSingle:swap_router_02']
    );
    expect(report.payload.deadline).toBeNull();
    expect(
      report.simulation.notes.some((n) => /SwapRouter02/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('lists router fields in the text header', () => {
    const report = generateJsonReport(exactInputSingle(OTHER))!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(formatDetectedHeader(report)).toEqual([
      `Detected: Uniswap V3 SwapRouter ${UNISWAP_V3_SIGNATURES['exactInputSingle:swap_router']}`,
      'Side: exact in',
      'Pool: single',
      `Recipient: ${OTHER}`,
    ]);
  });

  it('prints path, recipient and limits in the footer', () => {
    const report = generateJsonReport(exactInputSingle(OTHER))!;
    expect(formatReportFooter(report)).toEqual(
      expect.arrayContaining([
        `Token in: ${USDC} (USD Coin (token))`,
        `Token out: ${WETH} (Wrapped Ether (token))`,
        `Path [0] fee=3000 ${USDC} (USD Coin (token))`,
        `Path [1] ${WETH} (Wrapped Ether (token))`,
        `Recipient: ${OTHER}`,
        'Amount in: 1000',
        'Minimum output: 900',
        `Deadline: ${DEADLINE}`,
      ])
    );
  });

  it('renders the swap in the HTML table without raw markup', () => {
    const report = generateJsonReport(exactInputSingle(OTHER))!;
    const html = renderHtmlReport(report);
    expect(html).toContain('<code>uniswap_v3</code>');
    expect(html).toContain('<th>side</th><td>exact in</td>');
    expect(html).toContain('<th>router</th><td>SwapRouter</td>');
    expect(html).toContain(`<th>token in</th><td>${USDC} (USD Coin)</td>`);
    expect(html).toContain(`<th>recipient</th><td>${OTHER}</td>`);
    expect(html).toContain('<th>minimum output</th><td>900</td>');
    expect(html).not.toContain('<script');
  });

  it('warns when an exact-in swap accepts any output', () => {
    const report = generateJsonReport(exactInputSingle(ME, 0n))!;
    expect(report.type).toBe('uniswap_v3');
    expect(report.risks).toEqual([UNISWAP_V3_ZERO_MIN_OUTPUT_RISK]);
    expect(report.severity).toBe('warn');
    expect(report.riskDetails[0].id).toBe(UNISWAP_V3_ZERO_MIN_OUTPUT_RISK);
    expect(isValidReport(report)).toBe(true);
  });

  it('warns when SwapRouter02 exactInputSingle has a zero floor', () => {
    const report = generateJsonReport(
      encodeRouter02('exactInputSingle', {
        tokenIn: USDC,
        tokenOut: WETH,
        fee: FEE_MID,
        recipient: ME,
        amountIn: 10n,
        amountOutMinimum: 0n,
        sqrtPriceLimitX96: 0n,
      })
    )!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(report.payload.abiFamily).toBe('swap_router_02');
    expect(report.risks).toEqual([UNISWAP_V3_ZERO_MIN_OUTPUT_RISK]);
    expect(report.severity).toBe('warn');
  });

  it('warns when a packed exactInput has a zero floor', () => {
    const report = generateJsonReport(
      encodeRouter('exactInput', {
        path: encodePath([USDC, WETH], [FEE_MID]),
        recipient: ME,
        deadline: DEADLINE,
        amountIn: 50n,
        amountOutMinimum: 0n,
      })
    )!;
    expect(report.risks).toEqual([UNISWAP_V3_ZERO_MIN_OUTPUT_RISK]);
    expect(report.severity).toBe('warn');
  });

  it('stays quiet for exact-out swaps and exact-in swaps with a floor', () => {
    const floor = generateJsonReport(exactInputSingle(ME, 1n))!;
    expect(floor.risks).toEqual([]);
    const exactOut = generateJsonReport(
      encodeRouter('exactOutputSingle', {
        tokenIn: DAI,
        tokenOut: USDC,
        fee: FEE_LOW,
        recipient: ME,
        deadline: DEADLINE,
        amountOut: 0n,
        amountInMaximum: 80n,
        sqrtPriceLimitX96: 0n,
      })
    )!;
    expect(exactOut.risks).toEqual([]);
    expect(exactOut.severity).toBe('info');
  });

  it('flags a phishing-listed recipient', () => {
    const report = generateJsonReport(exactInputSingle(PHISHING))!;
    expect(report.type).toBe('uniswap_v3');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing-listed recipient next to a zero floor', () => {
    const report = generateJsonReport(exactInputSingle(PHISHING, 0n))!;
    expect(report.risks).toEqual([
      PHISHING_SPENDER_RISK,
      UNISWAP_V3_ZERO_MIN_OUTPUT_RISK,
    ]);
    expect(report.severity).toBe('high');
  });

  it('flags a phishing-listed recipient on a packed SwapRouter02 exactOutput', () => {
    const report = generateJsonReport(
      encodeRouter02('exactOutput', {
        path: encodePath([WETH, USDC], [FEE_MID]),
        recipient: PHISHING,
        amountOut: 2n,
        amountInMaximum: 5n,
      })
    )!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(report.payload.abiFamily).toBe('swap_router_02');
    expect(report.payload.tokenOut?.address).toBe(WETH);
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });
});

describe('uniswap v3 periphery payment reports', () => {
  it('reports unwrapWETH9 with the WETH label', () => {
    const report = generateJsonReport(encodePayment('unwrapWETH9', [7n, OTHER]))!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(report.payload.variant).toBe('unwrapWETH9');
    expect(report.payload.action).toBe('unwrap_weth');
    expect(report.payload.signature).toBe(
      UNISWAP_V3_SIGNATURES['unwrapWETH9:swap_router_02']
    );
    expect(report.payload.side).toBeNull();
    expect(report.payload.tokenIn?.address).toBe(WETH9);
    expect(report.payload.tokenIn?.label?.name).toBe('Wrapped Ether');
    expect(report.payload.tokenOut).toBeNull();
    expect(report.payload.amountOutMin).toBe('7');
    expect(report.payload.recipient).toBe(OTHER);
    expect(report.payload.feeBips).toBeNull();
    expect(report.risks).toEqual([]);
    expect(
      report.simulation.notes.some((n) => /unwraps WETH/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('reports sweepToken and refundETH', () => {
    const sweep = generateJsonReport(
      encodePayment('sweepToken', [USDC, 4n, ME])
    )!;
    expect(sweep.type).toBe('uniswap_v3');
    if (sweep.type !== 'uniswap_v3') return;
    expect(sweep.payload.action).toBe('sweep_token');
    expect(sweep.payload.token?.address).toBe(USDC);
    expect(sweep.payload.token?.label?.name).toBe('USD Coin');
    expect(sweep.simulation.notes.some((n) => /sweeps leftover/.test(n))).toBe(
      true
    );
    expect(isValidReport(sweep)).toBe(true);

    const refund = generateJsonReport(encodePayment('refundETH'))!;
    expect(refund.type).toBe('uniswap_v3');
    if (refund.type !== 'uniswap_v3') return;
    expect(refund.payload.action).toBe('refund_eth');
    expect(refund.payload.tokenIn).toBeNull();
    expect(refund.risks).toEqual([]);
    expect(refund.simulation.notes.some((n) => /refunds leftover/.test(n))).toBe(
      true
    );
    expect(isValidReport(refund)).toBe(true);
  });

  it('lists unwrap fields in the text header and footer', () => {
    const report = generateJsonReport(encodePayment('unwrapWETH9', [7n, OTHER]))!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(formatDetectedHeader(report)).toEqual([
      `Detected: Uniswap V3 SwapRouter02 ${UNISWAP_V3_SIGNATURES['unwrapWETH9:swap_router_02']}`,
      'Action: unwrap WETH',
      `Recipient: ${OTHER}`,
    ]);
    expect(formatReportFooter(report)).toEqual(
      expect.arrayContaining([
        `Token in: ${WETH9} (Wrapped Ether (token))`,
        `Recipient: ${OTHER}`,
        'Minimum output: 7',
      ])
    );
  });

  it('renders unwrap and sweep in HTML without raw markup', () => {
    const html = renderHtmlReport(
      generateJsonReport(encodePayment('unwrapWETH9', [7n, OTHER]))!
    );
    expect(html).toContain('<th>action</th><td>unwrap WETH</td>');
    expect(html).toContain(`<th>recipient</th><td>${OTHER}</td>`);
    expect(html).not.toContain('<th>side</th>');
    expect(html).not.toContain('<script');
  });

  it('flags a phishing-listed unwrap recipient', () => {
    const report = generateJsonReport(
      encodePayment('unwrapWETH9', [1n, PHISHING])
    )!;
    expect(report.type).toBe('uniswap_v3');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing-listed sweep recipient', () => {
    const report = generateJsonReport(
      encodePayment('sweepToken', [USDC, 2n, PHISHING])
    )!;
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
  });

  it('flags a phishing-listed WithFee fee recipient', () => {
    const report = generateJsonReport(
      encodePayment('unwrapWETH9WithFee', [1n, ME, 25n, PHISHING])
    )!;
    expect(report.type).toBe('uniswap_v3');
    if (report.type !== 'uniswap_v3') return;
    expect(report.payload.feeBips).toBe('25');
    expect(report.payload.feeRecipient).toBe(PHISHING);
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('decodes a SwapRouter02 multicall that wraps a swap and unwrap', () => {
    const swap = encodeRouter02('exactInputSingle', {
      tokenIn: USDC,
      tokenOut: WETH,
      fee: FEE_MID,
      recipient: ME,
      amountIn: 10n,
      amountOutMinimum: 9n,
      sqrtPriceLimitX96: 0n,
    });
    const unwrap = encodePayment('unwrapWETH9', [9n, OTHER]);
    const report = generateJsonReport(
      encodePayment('multicall', [[swap, unwrap]])
    )!;
    expect(report.type).toBe('multicall');
    if (report.type !== 'multicall') return;
    expect(report.payload.calls).toHaveLength(2);
    expect(report.payload.calls[0]!.report?.type).toBe('uniswap_v3');
    expect(report.payload.calls[1]!.report?.type).toBe('uniswap_v3');
    const innerSwap = report.payload.calls[0]!.report;
    const innerUnwrap = report.payload.calls[1]!.report;
    if (innerSwap?.type !== 'uniswap_v3' || innerUnwrap?.type !== 'uniswap_v3') {
      return;
    }
    expect(innerSwap.payload.action).toBe('swap');
    expect(innerUnwrap.payload.action).toBe('unwrap_weth');
    expect(innerUnwrap.payload.recipient).toBe(OTHER);
    expect(report.risks).toEqual([]);
    expect(report.unchecked).toEqual([]);
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing unwrap hidden in a deadline multicall', () => {
    const swap = encodeRouter02('exactInputSingle', {
      tokenIn: USDC,
      tokenOut: WETH,
      fee: FEE_MID,
      recipient: ME,
      amountIn: 10n,
      amountOutMinimum: 9n,
      sqrtPriceLimitX96: 0n,
    });
    const unwrap = encodePayment('unwrapWETH9', [9n, PHISHING]);
    const report = generateJsonReport(
      encodePayment('multicall', [DEADLINE, [swap, unwrap]])
    )!;
    expect(report.type).toBe('multicall');
    if (report.type !== 'multicall') return;
    expect(report.payload.variant).toBe('multicall_deadline');
    expect(report.payload.calls[1]!.report?.type).toBe('uniswap_v3');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(report.unchecked).toEqual([]);
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing sweep inside a SwapRouter02 multicall with refundETH', () => {
    const sweep = encodePayment('sweepToken', [DAI, 1n, PHISHING]);
    const refund = encodePayment('refundETH');
    const report = generateJsonReport(
      encodePayment('multicall', [[sweep, refund]])
    )!;
    expect(report.type).toBe('multicall');
    if (report.type !== 'multicall') return;
    expect(report.payload.calls[0]!.report?.type).toBe('uniswap_v3');
    expect(report.payload.calls[1]!.report?.type).toBe('uniswap_v3');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.unchecked).toEqual([]);
  });
});
