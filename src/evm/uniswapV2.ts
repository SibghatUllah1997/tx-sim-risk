import {
  decodeFunctionData,
  parseAbi,
  toFunctionSelector,
  type AbiFunction,
  type Hex,
} from 'viem';
import { isHexString, isZeroAddress, stripHexPrefix } from './hex';

/** Swap paths longer than this are rejected. */
export const MAX_UNISWAP_V2_PATH = 16;

/** Risk id when an exact-in swap accepts any output amount. */
export const UNISWAP_V2_ZERO_MIN_OUTPUT_RISK = 'uniswap_v2_zero_min_output';

/** Uniswap V2 Router02 on Ethereum mainnet. */
export const UNISWAP_V2_ROUTER = '0x7a250d5630b4cf539739df2c5dacb4c659f2488d';

/** Which Uniswap V2 Router02 swap the calldata used. */
export type UniswapV2Variant =
  | 'swapExactTokensForTokens'
  | 'swapTokensForExactTokens'
  | 'swapExactETHForTokens'
  | 'swapTokensForExactETH'
  | 'swapExactTokensForETH'
  | 'swapETHForExactTokens'
  | 'swapExactTokensForTokensSupportingFeeOnTransferTokens'
  | 'swapExactETHForTokensSupportingFeeOnTransferTokens'
  | 'swapExactTokensForETHSupportingFeeOnTransferTokens';

/** Whether the caller names the input amount or the output amount. */
export type UniswapV2Side = 'exact_in' | 'exact_out';

export type UniswapV2Decoded = {
  method: 'uniswap_v2';
  variant: UniswapV2Variant;
  signature: string;
  side: UniswapV2Side;
  tokenInIsEth: boolean;
  tokenOutIsEth: boolean;
  supportsFeeOnTransfer: boolean;
  /** Exact-in ERC-20 input. Null when the caller pays native ETH. */
  amountIn: bigint | null;
  /** Exact-in minimum tokens/ETH out. Null on exact-out swaps. */
  amountOutMin: bigint | null;
  /** Exact-out tokens/ETH the caller wants. Null on exact-in swaps. */
  amountOut: bigint | null;
  /** Exact-out maximum tokens in. Null when the caller pays native ETH. */
  amountInMax: bigint | null;
  path: string[];
  to: string;
  deadline: bigint;
};

const ABI_TEXT: Readonly<Record<UniswapV2Variant, string>> = Object.freeze({
  swapExactTokensForTokens:
    'function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  swapTokensForExactTokens:
    'function swapTokensForExactTokens(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)',
  swapExactETHForTokens:
    'function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  swapTokensForExactETH:
    'function swapTokensForExactETH(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)',
  swapExactTokensForETH:
    'function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  swapETHForExactTokens:
    'function swapETHForExactTokens(uint256 amountOut, address[] path, address to, uint256 deadline)',
  swapExactTokensForTokensSupportingFeeOnTransferTokens:
    'function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  swapExactETHForTokensSupportingFeeOnTransferTokens:
    'function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  swapExactTokensForETHSupportingFeeOnTransferTokens:
    'function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
});

/** Canonical ABI signatures, keyed by variant. */
export const UNISWAP_V2_SIGNATURES: Readonly<Record<UniswapV2Variant, string>> =
  Object.freeze({
    swapExactTokensForTokens:
      'swapExactTokensForTokens(uint256,uint256,address[],address,uint256)',
    swapTokensForExactTokens:
      'swapTokensForExactTokens(uint256,uint256,address[],address,uint256)',
    swapExactETHForTokens:
      'swapExactETHForTokens(uint256,address[],address,uint256)',
    swapTokensForExactETH:
      'swapTokensForExactETH(uint256,uint256,address[],address,uint256)',
    swapExactTokensForETH:
      'swapExactTokensForETH(uint256,uint256,address[],address,uint256)',
    swapETHForExactTokens: 'swapETHForExactTokens(uint256,address[],address,uint256)',
    swapExactTokensForTokensSupportingFeeOnTransferTokens:
      'swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)',
    swapExactETHForTokensSupportingFeeOnTransferTokens:
      'swapExactETHForTokensSupportingFeeOnTransferTokens(uint256,address[],address,uint256)',
    swapExactTokensForETHSupportingFeeOnTransferTokens:
      'swapExactTokensForETHSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)',
  });

type CatalogEntry = {
  variant: UniswapV2Variant;
  item: AbiFunction;
};

function buildCatalog(): Map<string, CatalogEntry> {
  const bySelector = new Map<string, CatalogEntry>();
  for (const variant of Object.keys(ABI_TEXT) as UniswapV2Variant[]) {
    const item = parseAbi([ABI_TEXT[variant]])[0] as AbiFunction;
    bySelector.set(toFunctionSelector(item), { variant, item });
  }
  return bySelector;
}

const CATALOG = buildCatalog();
const CATALOG_ABI = Array.from(CATALOG.values()).map((entry) => entry.item);

function asAddress(value: string): string {
  return `0x${stripHexPrefix(value).toLowerCase()}`;
}

function asBigint(value: bigint | number): bigint {
  return typeof value === 'bigint' ? value : BigInt(value);
}

/** Whether the caller names the input amount or the output amount. */
export function uniswapV2Side(variant: UniswapV2Variant): UniswapV2Side {
  return variant === 'swapTokensForExactTokens' ||
    variant === 'swapTokensForExactETH' ||
    variant === 'swapETHForExactTokens'
    ? 'exact_out'
    : 'exact_in';
}

/** True when the caller pays native ETH instead of an ERC-20. */
export function uniswapV2TokenInIsEth(variant: UniswapV2Variant): boolean {
  return (
    variant === 'swapExactETHForTokens' ||
    variant === 'swapExactETHForTokensSupportingFeeOnTransferTokens' ||
    variant === 'swapETHForExactTokens'
  );
}

/** True when the swap unwraps the last hop to native ETH. */
export function uniswapV2TokenOutIsEth(variant: UniswapV2Variant): boolean {
  return (
    variant === 'swapExactTokensForETH' ||
    variant === 'swapExactTokensForETHSupportingFeeOnTransferTokens' ||
    variant === 'swapTokensForExactETH'
  );
}

/** True when the entry point skips a pair's `transfer` return-value check. */
export function uniswapV2SupportsFeeOnTransfer(
  variant: UniswapV2Variant
): boolean {
  return (
    variant === 'swapExactTokensForTokensSupportingFeeOnTransferTokens' ||
    variant === 'swapExactETHForTokensSupportingFeeOnTransferTokens' ||
    variant === 'swapExactTokensForETHSupportingFeeOnTransferTokens'
  );
}

/**
 * True when `address` is a named recipient, not the implicit zero address.
 */
export function isUniswapV2NamedAddress(
  address: string | null | undefined
): address is string {
  if (!address) return false;
  return !isZeroAddress(address);
}

function parsePath(raw: readonly string[], signature: string): string[] {
  if (raw.length < 2) {
    throw new Error(
      `Swap path has ${raw.length} token${raw.length === 1 ? '' : 's'}; Uniswap V2 needs at least 2`
    );
  }
  if (raw.length > MAX_UNISWAP_V2_PATH) {
    throw new Error(
      `Swap path has ${raw.length} tokens; the limit is ${MAX_UNISWAP_V2_PATH}`
    );
  }
  return raw.map(asAddress);
}

function amountsFor(
  variant: UniswapV2Variant,
  args: readonly unknown[]
): Pick<
  UniswapV2Decoded,
  'amountIn' | 'amountOutMin' | 'amountOut' | 'amountInMax' | 'path' | 'to' | 'deadline'
> {
  const signature = UNISWAP_V2_SIGNATURES[variant];
  const ethIn = uniswapV2TokenInIsEth(variant);
  const exactOut = uniswapV2Side(variant) === 'exact_out';

  if (ethIn && exactOut) {
    return {
      amountIn: null,
      amountOutMin: null,
      amountOut: asBigint(args[0] as bigint | number),
      amountInMax: null,
      path: parsePath(args[1] as readonly string[], signature),
      to: asAddress(args[2] as string),
      deadline: asBigint(args[3] as bigint | number),
    };
  }
  if (ethIn) {
    return {
      amountIn: null,
      amountOutMin: asBigint(args[0] as bigint | number),
      amountOut: null,
      amountInMax: null,
      path: parsePath(args[1] as readonly string[], signature),
      to: asAddress(args[2] as string),
      deadline: asBigint(args[3] as bigint | number),
    };
  }
  if (exactOut) {
    return {
      amountIn: null,
      amountOutMin: null,
      amountOut: asBigint(args[0] as bigint | number),
      amountInMax: asBigint(args[1] as bigint | number),
      path: parsePath(args[2] as readonly string[], signature),
      to: asAddress(args[3] as string),
      deadline: asBigint(args[4] as bigint | number),
    };
  }
  return {
    amountIn: asBigint(args[0] as bigint | number),
    amountOutMin: asBigint(args[1] as bigint | number),
    amountOut: null,
    amountInMax: null,
    path: parsePath(args[2] as readonly string[], signature),
    to: asAddress(args[3] as string),
    deadline: asBigint(args[4] as bigint | number),
  };
}

/**
 * Decode a Uniswap V2 Router02 swap, or null when the selector is not a
 * known swap ABI. Throws when the selector matches but the arguments are
 * malformed or the path is too short or too long.
 */
export function decodeUniswapV2(data: string): UniswapV2Decoded | null {
  if (!isHexString(data)) {
    throw new Error('Invalid hex data');
  }
  const hex = stripHexPrefix(data).toLowerCase();
  if (hex.length < 8) return null;
  const selector = `0x${hex.slice(0, 8)}`;
  const entry = CATALOG.get(selector);
  if (!entry) return null;

  const variant = entry.variant;
  const signature = UNISWAP_V2_SIGNATURES[variant];
  let args: readonly unknown[];
  try {
    const decoded = decodeFunctionData({
      abi: CATALOG_ABI,
      data: `0x${hex}` as Hex,
    });
    args = (decoded.args ?? []) as readonly unknown[];
  } catch {
    throw new Error(`Malformed arguments for ${signature}`);
  }

  return {
    method: 'uniswap_v2',
    variant,
    signature,
    side: uniswapV2Side(variant),
    tokenInIsEth: uniswapV2TokenInIsEth(variant),
    tokenOutIsEth: uniswapV2TokenOutIsEth(variant),
    supportsFeeOnTransfer: uniswapV2SupportsFeeOnTransfer(variant),
    ...amountsFor(variant, args),
  };
}

/**
 * True when an exact-in swap would go through at any price: `amountOutMin`
 * is zero. Exact-out swaps name the output instead, so they are never this.
 */
export function uniswapV2AcceptsZeroOutput(decoded: UniswapV2Decoded): boolean {
  return decoded.amountOutMin === 0n;
}
