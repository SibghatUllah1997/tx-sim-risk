import { describe, expect, it } from 'vitest';
import {
  encodeFunctionData,
  parseAbi,
  toFunctionSelector,
  type AbiFunction,
  type Hex,
} from 'viem';
import {
  MAX_UNISWAP_V2_PATH,
  UNISWAP_V2_ROUTER,
  UNISWAP_V2_SIGNATURES,
  decodeUniswapV2,
  isUniswapV2NamedAddress,
  uniswapV2AcceptsZeroOutput,
  uniswapV2Side,
  uniswapV2SupportsFeeOnTransfer,
  uniswapV2TokenInIsEth,
  uniswapV2TokenOutIsEth,
  type UniswapV2Variant,
} from '../src/evm/uniswapV2';

const WETH: Hex = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const USDC: Hex = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const DAI: Hex = '0x6b175474e89094c44da98b954eedeac495271d0f';
const ME: Hex = '0x3333333333333333333333333333333333333333';
const OTHER: Hex = '0x4444444444444444444444444444444444444444';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';
const DEADLINE = 1_900_000_000n;

const ABI = parseAbi([
  'function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapTokensForExactTokens(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)',
  'function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapTokensForExactETH(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)',
  'function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapETHForExactTokens(uint256 amountOut, address[] path, address to, uint256 deadline)',
  'function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
]);

function encode(functionName: string, args: unknown[]): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName,
    args,
  } as Parameters<typeof encodeFunctionData>[0]);
}

describe('uniswap v2 signatures', () => {
  it('give the same selector as the ABI text for every variant', () => {
    for (const item of ABI as readonly AbiFunction[]) {
      const variant = item.name as UniswapV2Variant;
      const fromSignature = parseAbi([
        `function ${UNISWAP_V2_SIGNATURES[variant]}`,
      ])[0] as AbiFunction;
      expect(toFunctionSelector(fromSignature)).toBe(toFunctionSelector(item));
    }
  });

  it('keeps the router address lowercase', () => {
    expect(UNISWAP_V2_ROUTER).toBe(UNISWAP_V2_ROUTER.toLowerCase());
  });
});

describe('decodeUniswapV2', () => {
  it('decodes an exact-in token swap', () => {
    const decoded = decodeUniswapV2(
      encode('swapExactTokensForTokens', [
        1_000n,
        900n,
        [USDC, WETH, DAI],
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(decoded.variant).toBe('swapExactTokensForTokens');
    expect(decoded.side).toBe('exact_in');
    expect(decoded.signature).toBe(UNISWAP_V2_SIGNATURES.swapExactTokensForTokens);
    expect(decoded.tokenInIsEth).toBe(false);
    expect(decoded.tokenOutIsEth).toBe(false);
    expect(decoded.supportsFeeOnTransfer).toBe(false);
    expect(decoded.amountIn).toBe(1_000n);
    expect(decoded.amountOutMin).toBe(900n);
    expect(decoded.amountOut).toBeNull();
    expect(decoded.amountInMax).toBeNull();
    expect(decoded.path).toEqual([USDC, WETH, DAI]);
    expect(decoded.to).toBe(OTHER);
    expect(decoded.deadline).toBe(DEADLINE);
  });

  it('decodes an exact-out token swap', () => {
    const decoded = decodeUniswapV2(
      encode('swapTokensForExactTokens', [50n, 80n, [DAI, USDC], ME, DEADLINE])
    )!;
    expect(decoded.variant).toBe('swapTokensForExactTokens');
    expect(decoded.side).toBe('exact_out');
    expect(decoded.amountOut).toBe(50n);
    expect(decoded.amountInMax).toBe(80n);
    expect(decoded.amountIn).toBeNull();
    expect(decoded.amountOutMin).toBeNull();
    expect(decoded.path).toEqual([DAI, USDC]);
    expect(decoded.to).toBe(ME);
  });

  it('decodes exact-in ETH for tokens', () => {
    const decoded = decodeUniswapV2(
      encode('swapExactETHForTokens', [7n, [WETH, USDC], OTHER, DEADLINE])
    )!;
    expect(decoded.variant).toBe('swapExactETHForTokens');
    expect(decoded.tokenInIsEth).toBe(true);
    expect(decoded.tokenOutIsEth).toBe(false);
    expect(decoded.amountIn).toBeNull();
    expect(decoded.amountOutMin).toBe(7n);
    expect(decoded.path).toEqual([WETH, USDC]);
  });

  it('decodes exact-out ETH for tokens', () => {
    const decoded = decodeUniswapV2(
      encode('swapETHForExactTokens', [12n, [WETH, DAI], ME, DEADLINE])
    )!;
    expect(decoded.variant).toBe('swapETHForExactTokens');
    expect(decoded.side).toBe('exact_out');
    expect(decoded.tokenInIsEth).toBe(true);
    expect(decoded.amountOut).toBe(12n);
    expect(decoded.amountInMax).toBeNull();
    expect(decoded.amountOutMin).toBeNull();
  });

  it('decodes tokens for exact ETH', () => {
    const decoded = decodeUniswapV2(
      encode('swapTokensForExactETH', [3n, 9n, [USDC, WETH], OTHER, DEADLINE])
    )!;
    expect(decoded.tokenOutIsEth).toBe(true);
    expect(decoded.tokenInIsEth).toBe(false);
    expect(decoded.amountOut).toBe(3n);
    expect(decoded.amountInMax).toBe(9n);
  });

  it('decodes exact-in tokens for ETH', () => {
    const decoded = decodeUniswapV2(
      encode('swapExactTokensForETH', [100n, 1n, [DAI, WETH], ME, DEADLINE])
    )!;
    expect(decoded.variant).toBe('swapExactTokensForETH');
    expect(decoded.tokenOutIsEth).toBe(true);
    expect(decoded.amountIn).toBe(100n);
    expect(decoded.amountOutMin).toBe(1n);
  });

  it('marks the fee-on-transfer variants', () => {
    const token = decodeUniswapV2(
      encode('swapExactTokensForTokensSupportingFeeOnTransferTokens', [
        10n,
        8n,
        [USDC, DAI],
        ME,
        DEADLINE,
      ])
    )!;
    const ethIn = decodeUniswapV2(
      encode('swapExactETHForTokensSupportingFeeOnTransferTokens', [
        4n,
        [WETH, USDC],
        OTHER,
        DEADLINE,
      ])
    )!;
    const ethOut = decodeUniswapV2(
      encode('swapExactTokensForETHSupportingFeeOnTransferTokens', [
        11n,
        2n,
        [DAI, WETH],
        ME,
        DEADLINE,
      ])
    )!;
    expect(token.supportsFeeOnTransfer).toBe(true);
    expect(ethIn.supportsFeeOnTransfer).toBe(true);
    expect(ethOut.supportsFeeOnTransfer).toBe(true);
    expect(ethIn.tokenInIsEth).toBe(true);
    expect(ethOut.tokenOutIsEth).toBe(true);
    expect(token.amountIn).toBe(10n);
    expect(ethIn.amountOutMin).toBe(4n);
  });

  it('returns null for an unrelated selector and short hex', () => {
    expect(decodeUniswapV2('0x095ea7b3')).toBeNull();
    expect(decodeUniswapV2('0x12')).toBeNull();
  });

  it('rejects non-hex input and truncated arguments', () => {
    expect(() => decodeUniswapV2('nope')).toThrow(/Invalid hex/);
    const data = encode('swapExactTokensForTokens', [
      1n,
      1n,
      [USDC, DAI],
      ME,
      DEADLINE,
    ]);
    expect(() => decodeUniswapV2(data.slice(0, 10))).toThrow(/Malformed arguments/);
  });

  it('enforces the path length limits', () => {
    expect(() =>
      decodeUniswapV2(
        encode('swapExactTokensForTokens', [1n, 1n, [USDC], ME, DEADLINE])
      )
    ).toThrow(/at least 2/);
    const long = Array.from({ length: MAX_UNISWAP_V2_PATH + 1 }, () => USDC);
    expect(() =>
      decodeUniswapV2(
        encode('swapExactTokensForTokens', [1n, 1n, long, ME, DEADLINE])
      )
    ).toThrow(/limit is 16/);
  });
});

describe('uniswap v2 helpers', () => {
  it('maps variants onto side and ETH hops', () => {
    expect(uniswapV2Side('swapExactTokensForTokens')).toBe('exact_in');
    expect(uniswapV2Side('swapTokensForExactTokens')).toBe('exact_out');
    expect(uniswapV2Side('swapETHForExactTokens')).toBe('exact_out');
    expect(uniswapV2TokenInIsEth('swapExactETHForTokens')).toBe(true);
    expect(uniswapV2TokenInIsEth('swapExactTokensForETH')).toBe(false);
    expect(uniswapV2TokenOutIsEth('swapExactTokensForETH')).toBe(true);
    expect(uniswapV2TokenOutIsEth('swapExactETHForTokens')).toBe(false);
    expect(
      uniswapV2SupportsFeeOnTransfer(
        'swapExactTokensForETHSupportingFeeOnTransferTokens'
      )
    ).toBe(true);
    expect(uniswapV2SupportsFeeOnTransfer('swapExactTokensForETH')).toBe(false);
  });

  it('treats the zero address as unnamed', () => {
    expect(isUniswapV2NamedAddress(ZERO)).toBe(false);
    expect(isUniswapV2NamedAddress(ME)).toBe(true);
    expect(isUniswapV2NamedAddress(null)).toBe(false);
  });

  it('spots a zero output floor only on exact-in swaps', () => {
    const zeroIn = decodeUniswapV2(
      encode('swapExactTokensForETH', [100n, 0n, [DAI, WETH], ME, DEADLINE])
    )!;
    const floorIn = decodeUniswapV2(
      encode('swapExactTokensForETH', [100n, 1n, [DAI, WETH], ME, DEADLINE])
    )!;
    const ethInZero = decodeUniswapV2(
      encode('swapExactETHForTokens', [0n, [WETH, USDC], ME, DEADLINE])
    )!;
    const exactOut = decodeUniswapV2(
      encode('swapTokensForExactTokens', [0n, 80n, [DAI, USDC], ME, DEADLINE])
    )!;
    expect(uniswapV2AcceptsZeroOutput(zeroIn)).toBe(true);
    expect(uniswapV2AcceptsZeroOutput(floorIn)).toBe(false);
    expect(uniswapV2AcceptsZeroOutput(ethInZero)).toBe(true);
    expect(uniswapV2AcceptsZeroOutput(exactOut)).toBe(false);
  });
});
