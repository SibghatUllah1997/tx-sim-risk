import { describe, expect, it } from 'vitest';
import {
  encodeFunctionData,
  parseAbi,
  toFunctionSelector,
  type AbiFunction,
  type Hex,
} from 'viem';
import {
  MAX_UNISWAP_V3_FEE_BIPS,
  MAX_UNISWAP_V3_HOPS,
  MIN_UNISWAP_V3_PATH_BYTES,
  UNISWAP_V3_SIGNATURES,
  UNISWAP_V3_SWAP_ROUTER,
  UNISWAP_V3_SWAP_ROUTER_02,
  WETH9,
  decodeUniswapV3,
  isUniswapV3NamedAddress,
  parseUniswapV3Path,
  uniswapV3AcceptsZeroOutput,
  uniswapV3Action,
  uniswapV3IsSingle,
  uniswapV3Side,
  type UniswapV3AbiFamily,
  type UniswapV3Variant,
} from '../src/evm/uniswapV3';

const WETH: Hex = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const USDC: Hex = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const DAI: Hex = '0x6b175474e89094c44da98b954eedeac495271d0f';
const ME: Hex = '0x3333333333333333333333333333333333333333';
const OTHER: Hex = '0x4444444444444444444444444444444444444444';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';
const DEADLINE = 1_900_000_000n;
const FEE_LOW = 500;
const FEE_MID = 3000;
const FEE_HIGH = 10_000;

const SWAP_ROUTER_ABI = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum) params)',
  'function exactOutputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum, uint160 sqrtPriceLimitX96) params)',
  'function exactOutput((bytes path, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum) params)',
]);

const SWAP_ROUTER_02_ABI = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'function exactInput((bytes path, address recipient, uint256 amountIn, uint256 amountOutMinimum) params)',
  'function exactOutputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountOut, uint256 amountInMaximum, uint160 sqrtPriceLimitX96) params)',
  'function exactOutput((bytes path, address recipient, uint256 amountOut, uint256 amountInMaximum) params)',
]);

const PAYMENT_ABI = parseAbi([
  'function unwrapWETH9(uint256 amountMinimum, address recipient)',
  'function unwrapWETH9WithFee(uint256 amountMinimum, address recipient, uint256 feeBips, address feeRecipient)',
  'function sweepToken(address token, uint256 amountMinimum, address recipient)',
  'function sweepTokenWithFee(address token, uint256 amountMinimum, address recipient, uint256 feeBips, address feeRecipient)',
  'function refundETH()',
]);

function encodePayment(functionName: string, args: unknown[] = []): Hex {
  return encodeFunctionData({
    abi: PAYMENT_ABI,
    functionName,
    args,
  } as Parameters<typeof encodeFunctionData>[0]);
}

function encodePath(tokens: readonly Hex[], fees: readonly number[]): Hex {
  if (tokens.length !== fees.length + 1) {
    throw new Error('path tokens must be one longer than fees');
  }
  let hex = tokens[0]!.slice(2);
  for (let i = 0; i < fees.length; i++) {
    hex += fees[i]!.toString(16).padStart(6, '0');
    hex += tokens[i + 1]!.slice(2);
  }
  return `0x${hex.toLowerCase()}`;
}

function encodeRouter(
  functionName: string,
  params: unknown,
  family: UniswapV3AbiFamily = 'swap_router'
): Hex {
  return encodeFunctionData({
    abi: family === 'swap_router' ? SWAP_ROUTER_ABI : SWAP_ROUTER_02_ABI,
    functionName,
    args: [params],
  } as Parameters<typeof encodeFunctionData>[0]);
}

function singleIn(
  extra: Partial<{
    tokenIn: Hex;
    tokenOut: Hex;
    fee: number;
    recipient: Hex;
    deadline: bigint;
    amountIn: bigint;
    amountOutMinimum: bigint;
    sqrtPriceLimitX96: bigint;
  }> = {},
  family: UniswapV3AbiFamily = 'swap_router'
): Hex {
  const base = {
    tokenIn: USDC,
    tokenOut: WETH,
    fee: FEE_MID,
    recipient: OTHER,
    amountIn: 1_000n,
    amountOutMinimum: 900n,
    sqrtPriceLimitX96: 0n,
  };
  if (family === 'swap_router') {
    return encodeRouter(
      'exactInputSingle',
      { ...base, deadline: DEADLINE, ...extra },
      family
    );
  }
  return encodeRouter('exactInputSingle', { ...base, ...extra }, family);
}

describe('uniswap v3 signatures', () => {
  it('gives the same selector as the ABI text for every SwapRouter variant', () => {
    for (const item of SWAP_ROUTER_ABI as readonly AbiFunction[]) {
      const variant = item.name as UniswapV3Variant;
      const fromSignature = parseAbi([
        `function ${UNISWAP_V3_SIGNATURES[`${variant}:swap_router`]}`,
      ])[0] as AbiFunction;
      expect(toFunctionSelector(fromSignature)).toBe(toFunctionSelector(item));
    }
  });

  it('gives the same selector as the ABI text for every SwapRouter02 variant', () => {
    for (const item of SWAP_ROUTER_02_ABI as readonly AbiFunction[]) {
      const variant = item.name as UniswapV3Variant;
      const fromSignature = parseAbi([
        `function ${UNISWAP_V3_SIGNATURES[`${variant}:swap_router_02`]}`,
      ])[0] as AbiFunction;
      expect(toFunctionSelector(fromSignature)).toBe(toFunctionSelector(item));
    }
  });

  it('keeps the two router families on different selectors', () => {
    const v1 = toFunctionSelector(
      (SWAP_ROUTER_ABI as readonly AbiFunction[]).find(
        (item) => item.name === 'exactInputSingle'
      )!
    );
    const v2 = toFunctionSelector(
      (SWAP_ROUTER_02_ABI as readonly AbiFunction[]).find(
        (item) => item.name === 'exactInputSingle'
      )!
    );
    expect(v1).not.toBe(v2);
  });

  it('keeps router addresses lowercase', () => {
    expect(UNISWAP_V3_SWAP_ROUTER).toBe(UNISWAP_V3_SWAP_ROUTER.toLowerCase());
    expect(UNISWAP_V3_SWAP_ROUTER_02).toBe(
      UNISWAP_V3_SWAP_ROUTER_02.toLowerCase()
    );
  });
});

describe('parseUniswapV3Path', () => {
  it('decodes a single hop and a two-hop path', () => {
    const one = parseUniswapV3Path(encodePath([USDC, WETH], [FEE_MID]));
    expect(one.tokens).toEqual([USDC, WETH]);
    expect(one.fees).toEqual([FEE_MID]);
    const two = parseUniswapV3Path(
      encodePath([USDC, WETH, DAI], [FEE_MID, FEE_LOW])
    );
    expect(two.tokens).toEqual([USDC, WETH, DAI]);
    expect(two.fees).toEqual([FEE_MID, FEE_LOW]);
  });

  it('rejects a truncated path, a bad length, and too many hops', () => {
    expect(() => parseUniswapV3Path(USDC)).toThrow(/at least 43/);
    const almost = `${encodePath([USDC, WETH], [FEE_MID])}aa`;
    expect(() => parseUniswapV3Path(almost)).toThrow(/token \+ fee \+ token/);
    const tokens = Array.from(
      { length: MAX_UNISWAP_V3_HOPS + 2 },
      () => USDC
    );
    const fees = Array.from({ length: MAX_UNISWAP_V3_HOPS + 1 }, () => FEE_MID);
    expect(() => parseUniswapV3Path(encodePath(tokens, fees))).toThrow(
      /limit is 16/
    );
  });

  it('rejects non-hex packed bytes', () => {
    expect(() => parseUniswapV3Path('nope')).toThrow(/not hex/);
  });
});

describe('decodeUniswapV3', () => {
  it('decodes SwapRouter exactInputSingle', () => {
    const decoded = decodeUniswapV3(singleIn())!;
    expect(decoded.variant).toBe('exactInputSingle');
    expect(decoded.abiFamily).toBe('swap_router');
    expect(decoded.side).toBe('exact_in');
    expect(decoded.isSingle).toBe(true);
    expect(decoded.signature).toBe(
      UNISWAP_V3_SIGNATURES['exactInputSingle:swap_router']
    );
    expect(decoded.tokenIn).toBe(USDC);
    expect(decoded.tokenOut).toBe(WETH);
    expect(decoded.path).toEqual([USDC, WETH]);
    expect(decoded.fees).toEqual([FEE_MID]);
    expect(decoded.amountIn).toBe(1_000n);
    expect(decoded.amountOutMin).toBe(900n);
    expect(decoded.amountOut).toBeNull();
    expect(decoded.amountInMax).toBeNull();
    expect(decoded.sqrtPriceLimitX96).toBe(0n);
    expect(decoded.recipient).toBe(OTHER);
    expect(decoded.deadline).toBe(DEADLINE);
  });

  it('decodes SwapRouter02 exactInputSingle without a deadline', () => {
    const decoded = decodeUniswapV3(singleIn({}, 'swap_router_02'))!;
    expect(decoded.abiFamily).toBe('swap_router_02');
    expect(decoded.signature).toBe(
      UNISWAP_V3_SIGNATURES['exactInputSingle:swap_router_02']
    );
    expect(decoded.deadline).toBeNull();
    expect(decoded.amountIn).toBe(1_000n);
    expect(decoded.recipient).toBe(OTHER);
  });

  it('decodes a packed exactInput multi-hop', () => {
    const path = encodePath([USDC, WETH, DAI], [FEE_MID, FEE_LOW]);
    const decoded = decodeUniswapV3(
      encodeRouter('exactInput', {
        path,
        recipient: ME,
        deadline: DEADLINE,
        amountIn: 50n,
        amountOutMinimum: 40n,
      })
    )!;
    expect(decoded.variant).toBe('exactInput');
    expect(decoded.isSingle).toBe(false);
    expect(decoded.tokenIn).toBe(USDC);
    expect(decoded.tokenOut).toBe(DAI);
    expect(decoded.path).toEqual([USDC, WETH, DAI]);
    expect(decoded.fees).toEqual([FEE_MID, FEE_LOW]);
    expect(decoded.amountIn).toBe(50n);
    expect(decoded.amountOutMin).toBe(40n);
    expect(decoded.sqrtPriceLimitX96).toBeNull();
  });

  it('decodes SwapRouter02 packed exactInput', () => {
    const path = encodePath([DAI, WETH], [FEE_HIGH]);
    const decoded = decodeUniswapV3(
      encodeRouter(
        'exactInput',
        {
          path,
          recipient: OTHER,
          amountIn: 8n,
          amountOutMinimum: 7n,
        },
        'swap_router_02'
      )
    )!;
    expect(decoded.abiFamily).toBe('swap_router_02');
    expect(decoded.path).toEqual([DAI, WETH]);
    expect(decoded.fees).toEqual([FEE_HIGH]);
    expect(decoded.deadline).toBeNull();
  });

  it('decodes exactOutputSingle with a price limit', () => {
    const decoded = decodeUniswapV3(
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
    expect(decoded.variant).toBe('exactOutputSingle');
    expect(decoded.side).toBe('exact_out');
    expect(decoded.tokenIn).toBe(DAI);
    expect(decoded.tokenOut).toBe(USDC);
    expect(decoded.amountOut).toBe(12n);
    expect(decoded.amountInMax).toBe(20n);
    expect(decoded.amountIn).toBeNull();
    expect(decoded.amountOutMin).toBeNull();
    expect(decoded.sqrtPriceLimitX96).toBe(1n);
  });

  it('treats a packed exactOutput path as tokenOut-first', () => {
    const path = encodePath([DAI, WETH, USDC], [FEE_MID, FEE_LOW]);
    const decoded = decodeUniswapV3(
      encodeRouter('exactOutput', {
        path,
        recipient: OTHER,
        deadline: DEADLINE,
        amountOut: 3n,
        amountInMaximum: 9n,
      })
    )!;
    expect(decoded.variant).toBe('exactOutput');
    expect(decoded.side).toBe('exact_out');
    expect(decoded.path).toEqual([DAI, WETH, USDC]);
    expect(decoded.tokenOut).toBe(DAI);
    expect(decoded.tokenIn).toBe(USDC);
    expect(decoded.amountOut).toBe(3n);
    expect(decoded.amountInMax).toBe(9n);
  });

  it('decodes SwapRouter02 exactOutputSingle and exactOutput', () => {
    const single = decodeUniswapV3(
      encodeRouter(
        'exactOutputSingle',
        {
          tokenIn: USDC,
          tokenOut: WETH,
          fee: FEE_MID,
          recipient: ME,
          amountOut: 4n,
          amountInMaximum: 6n,
          sqrtPriceLimitX96: 0n,
        },
        'swap_router_02'
      )
    )!;
    const packed = decodeUniswapV3(
      encodeRouter(
        'exactOutput',
        {
          path: encodePath([WETH, USDC], [FEE_MID]),
          recipient: OTHER,
          amountOut: 2n,
          amountInMaximum: 5n,
        },
        'swap_router_02'
      )
    )!;
    expect(single.abiFamily).toBe('swap_router_02');
    expect(single.deadline).toBeNull();
    expect(single.amountOut).toBe(4n);
    expect(packed.tokenOut).toBe(WETH);
    expect(packed.tokenIn).toBe(USDC);
    expect(packed.deadline).toBeNull();
  });

  it('returns null for an unrelated selector and short hex', () => {
    expect(decodeUniswapV3('0x095ea7b3')).toBeNull();
    expect(decodeUniswapV3('0x12')).toBeNull();
  });

  it('rejects non-hex input and truncated arguments', () => {
    expect(() => decodeUniswapV3('nope')).toThrow(/Invalid hex/);
    const data = singleIn();
    expect(() => decodeUniswapV3(data.slice(0, 10))).toThrow(
      /Malformed arguments/
    );
  });

  it('enforces packed path length limits on exactInput', () => {
    expect(() =>
      decodeUniswapV3(
        encodeRouter('exactInput', {
          path: USDC,
          recipient: ME,
          deadline: DEADLINE,
          amountIn: 1n,
          amountOutMinimum: 1n,
        })
      )
    ).toThrow(/at least 43/);
    const tokens = Array.from(
      { length: MAX_UNISWAP_V3_HOPS + 2 },
      () => USDC
    );
    const fees = Array.from({ length: MAX_UNISWAP_V3_HOPS + 1 }, () => FEE_MID);
    expect(() =>
      decodeUniswapV3(
        encodeRouter('exactInput', {
          path: encodePath(tokens, fees),
          recipient: ME,
          deadline: DEADLINE,
          amountIn: 1n,
          amountOutMinimum: 1n,
        })
      )
    ).toThrow(/limit is 16/);
  });
});

describe('uniswap v3 helpers', () => {
  it('maps variants onto side and single-pool', () => {
    expect(uniswapV3Side('exactInputSingle')).toBe('exact_in');
    expect(uniswapV3Side('exactInput')).toBe('exact_in');
    expect(uniswapV3Side('exactOutputSingle')).toBe('exact_out');
    expect(uniswapV3Side('exactOutput')).toBe('exact_out');
    expect(uniswapV3Side('unwrapWETH9')).toBeNull();
    expect(uniswapV3IsSingle('exactInputSingle')).toBe(true);
    expect(uniswapV3IsSingle('exactOutputSingle')).toBe(true);
    expect(uniswapV3IsSingle('exactInput')).toBe(false);
    expect(uniswapV3IsSingle('exactOutput')).toBe(false);
    expect(uniswapV3IsSingle('unwrapWETH9')).toBe(false);
    expect(uniswapV3Action('exactInput')).toBe('swap');
    expect(uniswapV3Action('unwrapWETH9WithFee')).toBe('unwrap_weth');
    expect(uniswapV3Action('sweepToken')).toBe('sweep_token');
    expect(uniswapV3Action('refundETH')).toBe('refund_eth');
  });

  it('treats the zero address as unnamed', () => {
    expect(isUniswapV3NamedAddress(ZERO)).toBe(false);
    expect(isUniswapV3NamedAddress(ME)).toBe(true);
    expect(isUniswapV3NamedAddress(null)).toBe(false);
  });

  it('spots a zero output floor only on exact-in swaps', () => {
    const zeroIn = decodeUniswapV3(
      singleIn({ amountOutMinimum: 0n })
    )!;
    const floorIn = decodeUniswapV3(singleIn({ amountOutMinimum: 1n }))!;
    const exactOut = decodeUniswapV3(
      encodeRouter('exactOutputSingle', {
        tokenIn: USDC,
        tokenOut: WETH,
        fee: FEE_MID,
        recipient: ME,
        deadline: DEADLINE,
        amountOut: 0n,
        amountInMaximum: 80n,
        sqrtPriceLimitX96: 0n,
      })
    )!;
    expect(uniswapV3AcceptsZeroOutput(zeroIn)).toBe(true);
    expect(uniswapV3AcceptsZeroOutput(floorIn)).toBe(false);
    expect(uniswapV3AcceptsZeroOutput(exactOut)).toBe(false);
    const unwrapZero = decodeUniswapV3(encodePayment('unwrapWETH9', [0n, ME]))!;
    expect(uniswapV3AcceptsZeroOutput(unwrapZero)).toBe(false);
    expect(MIN_UNISWAP_V3_PATH_BYTES).toBe(43);
  });
});

describe('decodeUniswapV3 periphery payments', () => {
  it('gives the same selector as the ABI text for every payment', () => {
    for (const item of PAYMENT_ABI as readonly AbiFunction[]) {
      const variant = item.name as UniswapV3Variant;
      const fromSignature = parseAbi([
        `function ${UNISWAP_V3_SIGNATURES[`${variant}:swap_router_02`]}`,
      ])[0] as AbiFunction;
      expect(toFunctionSelector(fromSignature)).toBe(toFunctionSelector(item));
    }
  });

  it('decodes unwrapWETH9 with the canonical WETH token', () => {
    const decoded = decodeUniswapV3(encodePayment('unwrapWETH9', [7n, OTHER]))!;
    expect(decoded.variant).toBe('unwrapWETH9');
    expect(decoded.action).toBe('unwrap_weth');
    expect(decoded.abiFamily).toBe('swap_router_02');
    expect(decoded.side).toBeNull();
    expect(decoded.tokenIn).toBe(WETH9);
    expect(decoded.tokenOut).toBeNull();
    expect(decoded.amountOutMin).toBe(7n);
    expect(decoded.recipient).toBe(OTHER);
    expect(decoded.path).toEqual([]);
    expect(decoded.feeBips).toBeNull();
    expect(decoded.deadline).toBeNull();
  });

  it('decodes unwrapWETH9WithFee including the fee recipient', () => {
    const decoded = decodeUniswapV3(
      encodePayment('unwrapWETH9WithFee', [3n, ME, 25n, OTHER])
    )!;
    expect(decoded.variant).toBe('unwrapWETH9WithFee');
    expect(decoded.feeBips).toBe(25n);
    expect(decoded.feeRecipient).toBe(OTHER);
    expect(decoded.recipient).toBe(ME);
  });

  it('decodes sweepToken and sweepTokenWithFee', () => {
    const sweep = decodeUniswapV3(
      encodePayment('sweepToken', [USDC, 4n, ME])
    )!;
    expect(sweep.variant).toBe('sweepToken');
    expect(sweep.action).toBe('sweep_token');
    expect(sweep.token).toBe(USDC);
    expect(sweep.tokenIn).toBe(USDC);
    expect(sweep.amountOutMin).toBe(4n);
    expect(sweep.recipient).toBe(ME);
    const withFee = decodeUniswapV3(
      encodePayment('sweepTokenWithFee', [DAI, 1n, OTHER, 10n, ME])
    )!;
    expect(withFee.variant).toBe('sweepTokenWithFee');
    expect(withFee.token).toBe(DAI);
    expect(withFee.feeBips).toBe(10n);
    expect(withFee.feeRecipient).toBe(ME);
  });

  it('decodes refundETH as an unnamed recipient', () => {
    const decoded = decodeUniswapV3(encodePayment('refundETH'))!;
    expect(decoded.variant).toBe('refundETH');
    expect(decoded.action).toBe('refund_eth');
    expect(decoded.recipient).toBe(ZERO);
    expect(decoded.amountOutMin).toBeNull();
    expect(decoded.tokenIn).toBeNull();
  });

  it('rejects a fee above 100% and truncated payment arguments', () => {
    expect(() =>
      decodeUniswapV3(
        encodePayment('unwrapWETH9WithFee', [
          1n,
          ME,
          BigInt(MAX_UNISWAP_V3_FEE_BIPS) + 1n,
          OTHER,
        ])
      )
    ).toThrow(/feeBips/);
    expect(() => decodeUniswapV3(encodePayment('unwrapWETH9', [1n, ME]).slice(0, 10))).toThrow(
      /Malformed arguments/
    );
  });
});
