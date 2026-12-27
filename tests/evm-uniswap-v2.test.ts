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
  uniswapV2Action,
  uniswapV2Side,
  uniswapV2SupportsFeeOnTransfer,
  uniswapV2TokenInIsEth,
  uniswapV2TokenOutIsEth,
  uniswapV2UsesPermit,
  type UniswapV2Variant,
} from '../src/evm/uniswapV2';

const WETH: Hex = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const USDC: Hex = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const DAI: Hex = '0x6b175474e89094c44da98b954eedeac495271d0f';
const ME: Hex = '0x3333333333333333333333333333333333333333';
const OTHER: Hex = '0x4444444444444444444444444444444444444444';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';
const DEADLINE = 1_900_000_000n;

const PERMIT_R: Hex = `0x${'11'.repeat(32)}`;
const PERMIT_S: Hex = `0x${'22'.repeat(32)}`;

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
  'function addLiquidity(address tokenA, address tokenB, uint256 amountADesired, uint256 amountBDesired, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)',
  'function addLiquidityETH(address token, uint256 amountTokenDesired, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
  'function removeLiquidity(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)',
  'function removeLiquidityETH(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
  'function removeLiquidityWithPermit(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s)',
  'function removeLiquidityETHWithPermit(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s)',
  'function removeLiquidityETHSupportingFeeOnTransferTokens(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
  'function removeLiquidityETHWithPermitSupportingFeeOnTransferTokens(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s)',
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
    expect(decoded.action).toBe('swap');
    expect(decoded.side).toBe('exact_in');
    expect(decoded.usesPermit).toBe(false);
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

  it('decodes addLiquidity for two ERC-20s', () => {
    const decoded = decodeUniswapV2(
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
    expect(decoded.variant).toBe('addLiquidity');
    expect(decoded.action).toBe('add_liquidity');
    expect(decoded.side).toBeNull();
    expect(decoded.signature).toBe(UNISWAP_V2_SIGNATURES.addLiquidity);
    expect(decoded.tokenInIsEth).toBe(false);
    expect(decoded.tokenOutIsEth).toBe(false);
    expect(decoded.supportsFeeOnTransfer).toBe(false);
    expect(decoded.usesPermit).toBe(false);
    expect(decoded.path).toEqual([]);
    expect(decoded.amountIn).toBeNull();
    expect(decoded.tokenA).toBe(USDC);
    expect(decoded.tokenB).toBe(DAI);
    expect(decoded.amountADesired).toBe(1_000n);
    expect(decoded.amountBDesired).toBe(900n);
    expect(decoded.amountAMin).toBe(990n);
    expect(decoded.amountBMin).toBe(880n);
    expect(decoded.liquidity).toBeNull();
    expect(decoded.approveMax).toBeNull();
    expect(decoded.to).toBe(OTHER);
    expect(decoded.deadline).toBe(DEADLINE);
  });

  it('decodes addLiquidityETH', () => {
    const decoded = decodeUniswapV2(
      encode('addLiquidityETH', [USDC, 50n, 45n, 1n, ME, DEADLINE])
    )!;
    expect(decoded.variant).toBe('addLiquidityETH');
    expect(decoded.action).toBe('add_liquidity');
    expect(decoded.tokenInIsEth).toBe(true);
    expect(decoded.tokenOutIsEth).toBe(false);
    expect(decoded.tokenA).toBe(USDC);
    expect(decoded.tokenB).toBeNull();
    expect(decoded.amountADesired).toBe(50n);
    expect(decoded.amountBDesired).toBeNull();
    expect(decoded.amountAMin).toBe(45n);
    expect(decoded.amountBMin).toBe(1n);
    expect(decoded.to).toBe(ME);
  });

  it('decodes removeLiquidity for two ERC-20s', () => {
    const decoded = decodeUniswapV2(
      encode('removeLiquidity', [DAI, USDC, 100n, 40n, 30n, OTHER, DEADLINE])
    )!;
    expect(decoded.variant).toBe('removeLiquidity');
    expect(decoded.action).toBe('remove_liquidity');
    expect(decoded.side).toBeNull();
    expect(decoded.tokenA).toBe(DAI);
    expect(decoded.tokenB).toBe(USDC);
    expect(decoded.liquidity).toBe(100n);
    expect(decoded.amountADesired).toBeNull();
    expect(decoded.amountAMin).toBe(40n);
    expect(decoded.amountBMin).toBe(30n);
    expect(decoded.approveMax).toBeNull();
    expect(decoded.to).toBe(OTHER);
  });

  it('decodes removeLiquidityETH', () => {
    const decoded = decodeUniswapV2(
      encode('removeLiquidityETH', [USDC, 80n, 10n, 2n, ME, DEADLINE])
    )!;
    expect(decoded.variant).toBe('removeLiquidityETH');
    expect(decoded.tokenOutIsEth).toBe(true);
    expect(decoded.tokenInIsEth).toBe(false);
    expect(decoded.tokenA).toBe(USDC);
    expect(decoded.tokenB).toBeNull();
    expect(decoded.liquidity).toBe(80n);
    expect(decoded.amountAMin).toBe(10n);
    expect(decoded.amountBMin).toBe(2n);
  });

  it('decodes removeLiquidityWithPermit and the ETH permit variants', () => {
    const token = decodeUniswapV2(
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
    const eth = decodeUniswapV2(
      encode('removeLiquidityETHWithPermit', [
        USDC,
        9n,
        3n,
        1n,
        ME,
        DEADLINE,
        false,
        28,
        PERMIT_R,
        PERMIT_S,
      ])
    )!;
    const fee = decodeUniswapV2(
      encode('removeLiquidityETHWithPermitSupportingFeeOnTransferTokens', [
        DAI,
        7n,
        2n,
        1n,
        ME,
        DEADLINE,
        true,
        27,
        PERMIT_R,
        PERMIT_S,
      ])
    )!;
    expect(token.usesPermit).toBe(true);
    expect(token.approveMax).toBe(true);
    expect(token.liquidity).toBe(12n);
    expect(token.to).toBe(OTHER);
    expect(eth.usesPermit).toBe(true);
    expect(eth.approveMax).toBe(false);
    expect(eth.tokenOutIsEth).toBe(true);
    expect(fee.usesPermit).toBe(true);
    expect(fee.supportsFeeOnTransfer).toBe(true);
    expect(fee.approveMax).toBe(true);
    expect(fee.tokenOutIsEth).toBe(true);
  });

  it('marks the fee-on-transfer removeLiquidityETH variant', () => {
    const decoded = decodeUniswapV2(
      encode('removeLiquidityETHSupportingFeeOnTransferTokens', [
        DAI,
        4n,
        1n,
        1n,
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(decoded.supportsFeeOnTransfer).toBe(true);
    expect(decoded.usesPermit).toBe(false);
    expect(decoded.approveMax).toBeNull();
    expect(decoded.tokenOutIsEth).toBe(true);
    expect(decoded.liquidity).toBe(4n);
  });

  it('rejects truncated liquidity arguments', () => {
    const data = encode('addLiquidityETH', [USDC, 1n, 1n, 1n, ME, DEADLINE]);
    expect(() => decodeUniswapV2(data.slice(0, 10))).toThrow(/Malformed arguments/);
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
    expect(uniswapV2Action('addLiquidity')).toBe('add_liquidity');
    expect(uniswapV2Action('addLiquidityETH')).toBe('add_liquidity');
    expect(uniswapV2Action('removeLiquidityETHWithPermit')).toBe(
      'remove_liquidity'
    );
    expect(uniswapV2Action('swapExactTokensForTokens')).toBe('swap');
    expect(uniswapV2Side('addLiquidity')).toBeNull();
    expect(uniswapV2TokenInIsEth('addLiquidityETH')).toBe(true);
    expect(uniswapV2TokenOutIsEth('removeLiquidityETH')).toBe(true);
    expect(
      uniswapV2SupportsFeeOnTransfer(
        'removeLiquidityETHSupportingFeeOnTransferTokens'
      )
    ).toBe(true);
    expect(uniswapV2UsesPermit('removeLiquidityWithPermit')).toBe(true);
    expect(uniswapV2UsesPermit('removeLiquidityETH')).toBe(false);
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
    const add = decodeUniswapV2(
      encode('addLiquidity', [USDC, DAI, 1n, 1n, 0n, 0n, ME, DEADLINE])
    )!;
    expect(uniswapV2AcceptsZeroOutput(add)).toBe(false);
  });
});
