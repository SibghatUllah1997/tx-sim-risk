import {
  decodeFunctionData,
  parseAbi,
  toFunctionSelector,
  type AbiFunction,
  type Hex,
} from 'viem';
import { isHexString, isZeroAddress, stripHexPrefix } from './hex';

/** Packed path hops longer than this are rejected. */
export const MAX_UNISWAP_V3_HOPS = 16;

/** Risk id when an exact-in swap accepts any output amount. */
export const UNISWAP_V3_ZERO_MIN_OUTPUT_RISK = 'uniswap_v3_zero_min_output';

/** Token address size in a packed Uniswap V3 path. */
const PATH_ADDR_SIZE = 20;
/** Pool fee size in a packed Uniswap V3 path. */
const PATH_FEE_SIZE = 3;
/** Bytes from one token to the next (address + fee). */
const PATH_NEXT_OFFSET = PATH_ADDR_SIZE + PATH_FEE_SIZE;
/** Minimum packed path: tokenIn + fee + tokenOut. */
export const MIN_UNISWAP_V3_PATH_BYTES = PATH_NEXT_OFFSET + PATH_ADDR_SIZE;

/** Uniswap V3 SwapRouter on Ethereum mainnet (deadline in the swap params). */
export const UNISWAP_V3_SWAP_ROUTER =
  '0xe592427a0aece92de3edee1f18e0157c05861564';

/** Uniswap SwapRouter02 on Ethereum mainnet (deadline lives on multicall). */
export const UNISWAP_V3_SWAP_ROUTER_02 =
  '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45';

/** Which swap entry point the calldata used. */
export type UniswapV3Variant =
  | 'exactInputSingle'
  | 'exactInput'
  | 'exactOutputSingle'
  | 'exactOutput';

/** SwapRouter (with deadline) vs SwapRouter02 (without). */
export type UniswapV3AbiFamily = 'swap_router' | 'swap_router_02';

/** Whether the caller names the input amount or the output amount. */
export type UniswapV3Side = 'exact_in' | 'exact_out';

export type UniswapV3Decoded = {
  method: 'uniswap_v3';
  variant: UniswapV3Variant;
  signature: string;
  abiFamily: UniswapV3AbiFamily;
  side: UniswapV3Side;
  /** True for the single-pool variants; false for packed multi-hop paths. */
  isSingle: boolean;
  /** Token the caller pays. For exact-out packed paths this is the last hop. */
  tokenIn: string;
  /** Token the recipient receives. For exact-out packed paths this is the first hop. */
  tokenOut: string;
  /** Tokens in packed-path order (tokenIn first on exact-in, tokenOut first on exact-out). */
  path: string[];
  /** Pool fee (uint24) between consecutive path tokens. */
  fees: number[];
  /** Exact-in ERC-20 input. Null on exact-out. */
  amountIn: bigint | null;
  /** Exact-in minimum tokens out. Null on exact-out. */
  amountOutMin: bigint | null;
  /** Exact-out tokens the caller wants. Null on exact-in. */
  amountOut: bigint | null;
  /** Exact-out maximum tokens in. Null on exact-in. */
  amountInMax: bigint | null;
  /** Single-pool price limit. Null on packed multi-hop calls. Zero means unused. */
  sqrtPriceLimitX96: bigint | null;
  recipient: string;
  /** SwapRouter only. SwapRouter02 leaves this null (deadline sits on multicall). */
  deadline: bigint | null;
};

type CatalogKey = `${UniswapV3Variant}:${UniswapV3AbiFamily}`;

const ABI_TEXT: Readonly<Record<CatalogKey, string>> = Object.freeze({
  'exactInputSingle:swap_router':
    'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'exactInput:swap_router':
    'function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum) params)',
  'exactOutputSingle:swap_router':
    'function exactOutputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum, uint160 sqrtPriceLimitX96) params)',
  'exactOutput:swap_router':
    'function exactOutput((bytes path, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum) params)',
  'exactInputSingle:swap_router_02':
    'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'exactInput:swap_router_02':
    'function exactInput((bytes path, address recipient, uint256 amountIn, uint256 amountOutMinimum) params)',
  'exactOutputSingle:swap_router_02':
    'function exactOutputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountOut, uint256 amountInMaximum, uint160 sqrtPriceLimitX96) params)',
  'exactOutput:swap_router_02':
    'function exactOutput((bytes path, address recipient, uint256 amountOut, uint256 amountInMaximum) params)',
});

/** Canonical ABI signatures, keyed by variant and router family. */
export const UNISWAP_V3_SIGNATURES: Readonly<Record<CatalogKey, string>> =
  Object.freeze({
    'exactInputSingle:swap_router':
      'exactInputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160))',
    'exactInput:swap_router':
      'exactInput((bytes,address,uint256,uint256,uint256))',
    'exactOutputSingle:swap_router':
      'exactOutputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160))',
    'exactOutput:swap_router':
      'exactOutput((bytes,address,uint256,uint256,uint256))',
    'exactInputSingle:swap_router_02':
      'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))',
    'exactInput:swap_router_02':
      'exactInput((bytes,address,uint256,uint256))',
    'exactOutputSingle:swap_router_02':
      'exactOutputSingle((address,address,uint24,address,uint256,uint256,uint160))',
    'exactOutput:swap_router_02':
      'exactOutput((bytes,address,uint256,uint256))',
  });

type CatalogEntry = {
  variant: UniswapV3Variant;
  abiFamily: UniswapV3AbiFamily;
  item: AbiFunction;
};

function buildCatalog(): Map<string, CatalogEntry> {
  const bySelector = new Map<string, CatalogEntry>();
  for (const key of Object.keys(ABI_TEXT) as CatalogKey[]) {
    const [variant, abiFamily] = key.split(':') as [
      UniswapV3Variant,
      UniswapV3AbiFamily,
    ];
    const item = parseAbi([ABI_TEXT[key]])[0] as AbiFunction;
    bySelector.set(toFunctionSelector(item), { variant, abiFamily, item });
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

function asFee(value: bigint | number): number {
  const n = typeof value === 'bigint' ? Number(value) : value;
  if (!Number.isInteger(n) || n < 0 || n > 0xffffff) {
    throw new Error(`Pool fee ${String(value)} is not a uint24`);
  }
  return n;
}

type PackedPath = { tokens: string[]; fees: number[] };

/**
 * Decode a packed Uniswap V3 path (`token + fee + token [+ fee + token]…`).
 * Throws when the bytes are too short, the length is not a valid hop layout,
 * or there are more hops than {@link MAX_UNISWAP_V3_HOPS}.
 */
export function parseUniswapV3Path(path: string): PackedPath {
  if (!isHexString(path)) {
    throw new Error('Packed path is not hex');
  }
  const hex = stripHexPrefix(path).toLowerCase();
  const bytes = hex.length / 2;
  if (bytes < MIN_UNISWAP_V3_PATH_BYTES) {
    throw new Error(
      `Packed path is ${bytes} byte${bytes === 1 ? '' : 's'}; Uniswap V3 needs at least ${MIN_UNISWAP_V3_PATH_BYTES}`
    );
  }
  if ((bytes - PATH_ADDR_SIZE) % PATH_NEXT_OFFSET !== 0) {
    throw new Error(
      `Packed path is ${bytes} bytes; Uniswap V3 paths are token + fee + token repeats`
    );
  }
  const hops = (bytes - PATH_ADDR_SIZE) / PATH_NEXT_OFFSET;
  if (hops > MAX_UNISWAP_V3_HOPS) {
    throw new Error(
      `Packed path has ${hops} hops; the limit is ${MAX_UNISWAP_V3_HOPS}`
    );
  }
  const tokens: string[] = [
    `0x${hex.slice(0, PATH_ADDR_SIZE * 2)}`,
  ];
  const fees: number[] = [];
  for (let hop = 0; hop < hops; hop++) {
    const feeStart = (PATH_ADDR_SIZE + hop * PATH_NEXT_OFFSET) * 2;
    const tokenStart = feeStart + PATH_FEE_SIZE * 2;
    fees.push(parseInt(hex.slice(feeStart, feeStart + PATH_FEE_SIZE * 2), 16));
    tokens.push(`0x${hex.slice(tokenStart, tokenStart + PATH_ADDR_SIZE * 2)}`);
  }
  return { tokens, fees };
}

/** Whether the caller names the input amount or the output amount. */
export function uniswapV3Side(variant: UniswapV3Variant): UniswapV3Side {
  return variant === 'exactOutputSingle' || variant === 'exactOutput'
    ? 'exact_out'
    : 'exact_in';
}

/** True when the entry point is a single-pool swap. */
export function uniswapV3IsSingle(variant: UniswapV3Variant): boolean {
  return variant === 'exactInputSingle' || variant === 'exactOutputSingle';
}

/**
 * True when `address` is a named recipient, not the implicit zero address.
 */
export function isUniswapV3NamedAddress(
  address: string | null | undefined
): address is string {
  if (!address) return false;
  return !isZeroAddress(address);
}

type ParamBag = Record<string, unknown>;

function asParams(raw: unknown): ParamBag {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as ParamBag;
  }
  throw new Error('Malformed Uniswap V3 params');
}

function paramAddress(params: ParamBag, key: string): string {
  const value = params[key];
  if (typeof value !== 'string') {
    throw new Error(`Missing ${key} in Uniswap V3 params`);
  }
  return asAddress(value);
}

function paramBigint(params: ParamBag, key: string): bigint {
  const value = params[key];
  if (typeof value !== 'bigint' && typeof value !== 'number') {
    throw new Error(`Missing ${key} in Uniswap V3 params`);
  }
  return asBigint(value);
}

function paramFee(params: ParamBag, key: string): number {
  const value = params[key];
  if (typeof value !== 'bigint' && typeof value !== 'number') {
    throw new Error(`Missing ${key} in Uniswap V3 params`);
  }
  return asFee(value);
}

function paramPath(params: ParamBag): PackedPath {
  const value = params.path;
  if (typeof value !== 'string') {
    throw new Error('Missing packed path in Uniswap V3 params');
  }
  return parseUniswapV3Path(value);
}

function fieldsFor(
  variant: UniswapV3Variant,
  abiFamily: UniswapV3AbiFamily,
  params: ParamBag
): Pick<
  UniswapV3Decoded,
  | 'tokenIn'
  | 'tokenOut'
  | 'path'
  | 'fees'
  | 'amountIn'
  | 'amountOutMin'
  | 'amountOut'
  | 'amountInMax'
  | 'sqrtPriceLimitX96'
  | 'recipient'
  | 'deadline'
> {
  const deadline =
    abiFamily === 'swap_router' ? paramBigint(params, 'deadline') : null;
  const recipient = paramAddress(params, 'recipient');
  const exactOut = uniswapV3Side(variant) === 'exact_out';
  const single = uniswapV3IsSingle(variant);

  if (single) {
    const tokenIn = paramAddress(params, 'tokenIn');
    const tokenOut = paramAddress(params, 'tokenOut');
    const fee = paramFee(params, 'fee');
    return {
      tokenIn,
      tokenOut,
      path: [tokenIn, tokenOut],
      fees: [fee],
      amountIn: exactOut ? null : paramBigint(params, 'amountIn'),
      amountOutMin: exactOut ? null : paramBigint(params, 'amountOutMinimum'),
      amountOut: exactOut ? paramBigint(params, 'amountOut') : null,
      amountInMax: exactOut ? paramBigint(params, 'amountInMaximum') : null,
      sqrtPriceLimitX96: paramBigint(params, 'sqrtPriceLimitX96'),
      recipient,
      deadline,
    };
  }

  const packed = paramPath(params);
  const tokenFirst = packed.tokens[0]!;
  const tokenLast = packed.tokens[packed.tokens.length - 1]!;
  return {
    tokenIn: exactOut ? tokenLast : tokenFirst,
    tokenOut: exactOut ? tokenFirst : tokenLast,
    path: packed.tokens,
    fees: packed.fees,
    amountIn: exactOut ? null : paramBigint(params, 'amountIn'),
    amountOutMin: exactOut ? null : paramBigint(params, 'amountOutMinimum'),
    amountOut: exactOut ? paramBigint(params, 'amountOut') : null,
    amountInMax: exactOut ? paramBigint(params, 'amountInMaximum') : null,
    sqrtPriceLimitX96: null,
    recipient,
    deadline,
  };
}

/**
 * Decode a Uniswap V3 SwapRouter / SwapRouter02 swap, or null when the
 * selector is not a known swap ABI. Throws when the selector matches but
 * the arguments are malformed or a packed path is too short or too long.
 */
export function decodeUniswapV3(data: string): UniswapV3Decoded | null {
  if (!isHexString(data)) {
    throw new Error('Invalid hex data');
  }
  const hex = stripHexPrefix(data).toLowerCase();
  if (hex.length < 8) return null;
  const selector = `0x${hex.slice(0, 8)}`;
  const entry = CATALOG.get(selector);
  if (!entry) return null;

  const { variant, abiFamily } = entry;
  const signature = UNISWAP_V3_SIGNATURES[`${variant}:${abiFamily}`];
  let params: ParamBag;
  try {
    const decoded = decodeFunctionData({
      abi: CATALOG_ABI,
      data: `0x${hex}` as Hex,
    });
    const args = (decoded.args ?? []) as readonly unknown[];
    params = asParams(args[0]);
  } catch (err) {
    if (err instanceof Error && /Packed path|uint24|Missing /.test(err.message)) {
      throw err;
    }
    throw new Error(`Malformed arguments for ${signature}`);
  }

  return {
    method: 'uniswap_v3',
    variant,
    signature,
    abiFamily,
    side: uniswapV3Side(variant),
    isSingle: uniswapV3IsSingle(variant),
    ...fieldsFor(variant, abiFamily, params),
  };
}

/**
 * True when an exact-in swap would go through at any price:
 * `amountOutMinimum` is zero. Exact-out swaps name other amounts, so they
 * are never this.
 */
export function uniswapV3AcceptsZeroOutput(decoded: UniswapV3Decoded): boolean {
  return decoded.amountOutMin === 0n;
}
