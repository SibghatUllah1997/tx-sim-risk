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

/** Which Uniswap V2 Router02 call the calldata used. */
export type UniswapV2Variant =
  | 'swapExactTokensForTokens'
  | 'swapTokensForExactTokens'
  | 'swapExactETHForTokens'
  | 'swapTokensForExactETH'
  | 'swapExactTokensForETH'
  | 'swapETHForExactTokens'
  | 'swapExactTokensForTokensSupportingFeeOnTransferTokens'
  | 'swapExactETHForTokensSupportingFeeOnTransferTokens'
  | 'swapExactTokensForETHSupportingFeeOnTransferTokens'
  | 'addLiquidity'
  | 'addLiquidityETH'
  | 'removeLiquidity'
  | 'removeLiquidityETH'
  | 'removeLiquidityWithPermit'
  | 'removeLiquidityETHWithPermit'
  | 'removeLiquidityETHSupportingFeeOnTransferTokens'
  | 'removeLiquidityETHWithPermitSupportingFeeOnTransferTokens';

/** Swap vs adding or removing pair liquidity. */
export type UniswapV2Action = 'swap' | 'add_liquidity' | 'remove_liquidity';

/** Whether the caller names the input amount or the output amount. */
export type UniswapV2Side = 'exact_in' | 'exact_out';

export type UniswapV2Decoded = {
  method: 'uniswap_v2';
  variant: UniswapV2Variant;
  signature: string;
  action: UniswapV2Action;
  /** Null on add/remove liquidity; those calls are not priced as a swap. */
  side: UniswapV2Side | null;
  tokenInIsEth: boolean;
  tokenOutIsEth: boolean;
  supportsFeeOnTransfer: boolean;
  usesPermit: boolean;
  /** Exact-in ERC-20 input. Null when the caller pays native ETH. */
  amountIn: bigint | null;
  /** Exact-in minimum tokens/ETH out. Null on exact-out swaps. */
  amountOutMin: bigint | null;
  /** Exact-out tokens/ETH the caller wants. Null on exact-in swaps. */
  amountOut: bigint | null;
  /** Exact-out maximum tokens in. Null when the caller pays native ETH. */
  amountInMax: bigint | null;
  path: string[];
  /** First pair token, or the ERC-20 on an ETH liquidity call. Null on swaps. */
  tokenA: string | null;
  /** Second pair token. Null on swaps and on ETH liquidity calls. */
  tokenB: string | null;
  amountADesired: bigint | null;
  amountBDesired: bigint | null;
  amountAMin: bigint | null;
  amountBMin: bigint | null;
  /** LP tokens burned on remove. Null on swaps and add-liquidity. */
  liquidity: bigint | null;
  /** Permit variants only: approve the router for uint256 max. */
  approveMax: boolean | null;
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
  addLiquidity:
    'function addLiquidity(address tokenA, address tokenB, uint256 amountADesired, uint256 amountBDesired, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)',
  addLiquidityETH:
    'function addLiquidityETH(address token, uint256 amountTokenDesired, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
  removeLiquidity:
    'function removeLiquidity(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)',
  removeLiquidityETH:
    'function removeLiquidityETH(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
  removeLiquidityWithPermit:
    'function removeLiquidityWithPermit(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s)',
  removeLiquidityETHWithPermit:
    'function removeLiquidityETHWithPermit(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s)',
  removeLiquidityETHSupportingFeeOnTransferTokens:
    'function removeLiquidityETHSupportingFeeOnTransferTokens(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
  removeLiquidityETHWithPermitSupportingFeeOnTransferTokens:
    'function removeLiquidityETHWithPermitSupportingFeeOnTransferTokens(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s)',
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
    addLiquidity:
      'addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)',
    addLiquidityETH:
      'addLiquidityETH(address,uint256,uint256,uint256,address,uint256)',
    removeLiquidity:
      'removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)',
    removeLiquidityETH:
      'removeLiquidityETH(address,uint256,uint256,uint256,address,uint256)',
    removeLiquidityWithPermit:
      'removeLiquidityWithPermit(address,address,uint256,uint256,uint256,address,uint256,bool,uint8,bytes32,bytes32)',
    removeLiquidityETHWithPermit:
      'removeLiquidityETHWithPermit(address,uint256,uint256,uint256,address,uint256,bool,uint8,bytes32,bytes32)',
    removeLiquidityETHSupportingFeeOnTransferTokens:
      'removeLiquidityETHSupportingFeeOnTransferTokens(address,uint256,uint256,uint256,address,uint256)',
    removeLiquidityETHWithPermitSupportingFeeOnTransferTokens:
      'removeLiquidityETHWithPermitSupportingFeeOnTransferTokens(address,uint256,uint256,uint256,address,uint256,bool,uint8,bytes32,bytes32)',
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

/** Swap vs add/remove liquidity for a given entry point. */
export function uniswapV2Action(variant: UniswapV2Variant): UniswapV2Action {
  switch (variant) {
    case 'addLiquidity':
    case 'addLiquidityETH':
      return 'add_liquidity';
    case 'removeLiquidity':
    case 'removeLiquidityETH':
    case 'removeLiquidityWithPermit':
    case 'removeLiquidityETHWithPermit':
    case 'removeLiquidityETHSupportingFeeOnTransferTokens':
    case 'removeLiquidityETHWithPermitSupportingFeeOnTransferTokens':
      return 'remove_liquidity';
    default:
      return 'swap';
  }
}

/** Whether the caller names the input amount or the output amount. */
export function uniswapV2Side(variant: UniswapV2Variant): UniswapV2Side | null {
  if (uniswapV2Action(variant) !== 'swap') return null;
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
    variant === 'swapETHForExactTokens' ||
    variant === 'addLiquidityETH'
  );
}

/** True when the call unwraps the last hop, or liquidity, to native ETH. */
export function uniswapV2TokenOutIsEth(variant: UniswapV2Variant): boolean {
  return (
    variant === 'swapExactTokensForETH' ||
    variant === 'swapExactTokensForETHSupportingFeeOnTransferTokens' ||
    variant === 'swapTokensForExactETH' ||
    variant === 'removeLiquidityETH' ||
    variant === 'removeLiquidityETHWithPermit' ||
    variant === 'removeLiquidityETHSupportingFeeOnTransferTokens' ||
    variant === 'removeLiquidityETHWithPermitSupportingFeeOnTransferTokens'
  );
}

/** True when the entry point skips a pair's `transfer` return-value check. */
export function uniswapV2SupportsFeeOnTransfer(
  variant: UniswapV2Variant
): boolean {
  return (
    variant === 'swapExactTokensForTokensSupportingFeeOnTransferTokens' ||
    variant === 'swapExactETHForTokensSupportingFeeOnTransferTokens' ||
    variant === 'swapExactTokensForETHSupportingFeeOnTransferTokens' ||
    variant === 'removeLiquidityETHSupportingFeeOnTransferTokens' ||
    variant === 'removeLiquidityETHWithPermitSupportingFeeOnTransferTokens'
  );
}

/** True when remove-liquidity uses a permit instead of a prior LP approve. */
export function uniswapV2UsesPermit(variant: UniswapV2Variant): boolean {
  return (
    variant === 'removeLiquidityWithPermit' ||
    variant === 'removeLiquidityETHWithPermit' ||
    variant === 'removeLiquidityETHWithPermitSupportingFeeOnTransferTokens'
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

function parsePath(raw: readonly string[]): string[] {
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

type FieldBag = Pick<
  UniswapV2Decoded,
  | 'amountIn'
  | 'amountOutMin'
  | 'amountOut'
  | 'amountInMax'
  | 'path'
  | 'tokenA'
  | 'tokenB'
  | 'amountADesired'
  | 'amountBDesired'
  | 'amountAMin'
  | 'amountBMin'
  | 'liquidity'
  | 'approveMax'
  | 'to'
  | 'deadline'
>;

const EMPTY_SWAP: Pick<
  FieldBag,
  | 'amountIn'
  | 'amountOutMin'
  | 'amountOut'
  | 'amountInMax'
  | 'path'
> = {
  amountIn: null,
  amountOutMin: null,
  amountOut: null,
  amountInMax: null,
  path: [],
};

const EMPTY_LIQUIDITY: Pick<
  FieldBag,
  | 'tokenA'
  | 'tokenB'
  | 'amountADesired'
  | 'amountBDesired'
  | 'amountAMin'
  | 'amountBMin'
  | 'liquidity'
  | 'approveMax'
> = {
  tokenA: null,
  tokenB: null,
  amountADesired: null,
  amountBDesired: null,
  amountAMin: null,
  amountBMin: null,
  liquidity: null,
  approveMax: null,
};

function swapFields(
  variant: UniswapV2Variant,
  args: readonly unknown[]
): FieldBag {
  const ethIn = uniswapV2TokenInIsEth(variant);
  const exactOut = uniswapV2Side(variant) === 'exact_out';

  if (ethIn && exactOut) {
    return {
      ...EMPTY_LIQUIDITY,
      amountIn: null,
      amountOutMin: null,
      amountOut: asBigint(args[0] as bigint | number),
      amountInMax: null,
      path: parsePath(args[1] as readonly string[]),
      to: asAddress(args[2] as string),
      deadline: asBigint(args[3] as bigint | number),
    };
  }
  if (ethIn) {
    return {
      ...EMPTY_LIQUIDITY,
      amountIn: null,
      amountOutMin: asBigint(args[0] as bigint | number),
      amountOut: null,
      amountInMax: null,
      path: parsePath(args[1] as readonly string[]),
      to: asAddress(args[2] as string),
      deadline: asBigint(args[3] as bigint | number),
    };
  }
  if (exactOut) {
    return {
      ...EMPTY_LIQUIDITY,
      amountIn: null,
      amountOutMin: null,
      amountOut: asBigint(args[0] as bigint | number),
      amountInMax: asBigint(args[1] as bigint | number),
      path: parsePath(args[2] as readonly string[]),
      to: asAddress(args[3] as string),
      deadline: asBigint(args[4] as bigint | number),
    };
  }
  return {
    ...EMPTY_LIQUIDITY,
    amountIn: asBigint(args[0] as bigint | number),
    amountOutMin: asBigint(args[1] as bigint | number),
    amountOut: null,
    amountInMax: null,
    path: parsePath(args[2] as readonly string[]),
    to: asAddress(args[3] as string),
    deadline: asBigint(args[4] as bigint | number),
  };
}

function liquidityFields(
  variant: UniswapV2Variant,
  args: readonly unknown[]
): FieldBag {
  const usesEth =
    variant === 'addLiquidityETH' ||
    variant === 'removeLiquidityETH' ||
    variant === 'removeLiquidityETHWithPermit' ||
    variant === 'removeLiquidityETHSupportingFeeOnTransferTokens' ||
    variant === 'removeLiquidityETHWithPermitSupportingFeeOnTransferTokens';
  const adding = uniswapV2Action(variant) === 'add_liquidity';
  const permit = uniswapV2UsesPermit(variant);

  if (adding && usesEth) {
    return {
      ...EMPTY_SWAP,
      tokenA: asAddress(args[0] as string),
      tokenB: null,
      amountADesired: asBigint(args[1] as bigint | number),
      amountBDesired: null,
      amountAMin: asBigint(args[2] as bigint | number),
      amountBMin: asBigint(args[3] as bigint | number),
      liquidity: null,
      approveMax: null,
      to: asAddress(args[4] as string),
      deadline: asBigint(args[5] as bigint | number),
    };
  }
  if (adding) {
    return {
      ...EMPTY_SWAP,
      tokenA: asAddress(args[0] as string),
      tokenB: asAddress(args[1] as string),
      amountADesired: asBigint(args[2] as bigint | number),
      amountBDesired: asBigint(args[3] as bigint | number),
      amountAMin: asBigint(args[4] as bigint | number),
      amountBMin: asBigint(args[5] as bigint | number),
      liquidity: null,
      approveMax: null,
      to: asAddress(args[6] as string),
      deadline: asBigint(args[7] as bigint | number),
    };
  }
  if (usesEth) {
    return {
      ...EMPTY_SWAP,
      tokenA: asAddress(args[0] as string),
      tokenB: null,
      amountADesired: null,
      amountBDesired: null,
      amountAMin: asBigint(args[2] as bigint | number),
      amountBMin: asBigint(args[3] as bigint | number),
      liquidity: asBigint(args[1] as bigint | number),
      approveMax: permit ? Boolean(args[6]) : null,
      to: asAddress(args[4] as string),
      deadline: asBigint(args[5] as bigint | number),
    };
  }
  return {
    ...EMPTY_SWAP,
    tokenA: asAddress(args[0] as string),
    tokenB: asAddress(args[1] as string),
    amountADesired: null,
    amountBDesired: null,
    amountAMin: asBigint(args[3] as bigint | number),
    amountBMin: asBigint(args[4] as bigint | number),
    liquidity: asBigint(args[2] as bigint | number),
    approveMax: permit ? Boolean(args[7]) : null,
    to: asAddress(args[5] as string),
    deadline: asBigint(args[6] as bigint | number),
  };
}

function fieldsFor(
  variant: UniswapV2Variant,
  args: readonly unknown[]
): FieldBag {
  return uniswapV2Action(variant) === 'swap'
    ? swapFields(variant, args)
    : liquidityFields(variant, args);
}

/**
 * Decode a Uniswap V2 Router02 swap or liquidity call, or null when the
 * selector is not a known Router02 ABI. Throws when the selector matches
 * but the arguments are malformed or a swap path is too short or too long.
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
    action: uniswapV2Action(variant),
    side: uniswapV2Side(variant),
    tokenInIsEth: uniswapV2TokenInIsEth(variant),
    tokenOutIsEth: uniswapV2TokenOutIsEth(variant),
    supportsFeeOnTransfer: uniswapV2SupportsFeeOnTransfer(variant),
    usesPermit: uniswapV2UsesPermit(variant),
    ...fieldsFor(variant, args),
  };
}

/**
 * True when an exact-in swap would go through at any price: `amountOutMin`
 * is zero. Exact-out swaps and liquidity calls name other amounts, so they
 * are never this.
 */
export function uniswapV2AcceptsZeroOutput(decoded: UniswapV2Decoded): boolean {
  return decoded.amountOutMin === 0n;
}
