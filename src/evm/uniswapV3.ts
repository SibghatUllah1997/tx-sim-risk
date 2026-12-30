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

/** Canonical WETH9 on Ethereum mainnet, used when unwrapping. */
export const WETH9 = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';

/** SwapRouter02 fee-on-unwrap/sweep is a uint256 bips value, max 100%. */
export const MAX_UNISWAP_V3_FEE_BIPS = 10_000;

/** Which swap or periphery-payment entry point the calldata used. */
export type UniswapV3Variant =
  | 'exactInputSingle'
  | 'exactInput'
  | 'exactOutputSingle'
  | 'exactOutput'
  | 'unwrapWETH9'
  | 'unwrapWETH9WithFee'
  | 'sweepToken'
  | 'sweepTokenWithFee'
  | 'refundETH';

export type UniswapV3SwapVariant =
  | 'exactInputSingle'
  | 'exactInput'
  | 'exactOutputSingle'
  | 'exactOutput';

export type UniswapV3PaymentVariant =
  | 'unwrapWETH9'
  | 'unwrapWETH9WithFee'
  | 'sweepToken'
  | 'sweepTokenWithFee'
  | 'refundETH';

/** Swap vs a leftover unwrap, token sweep, or ETH refund. */
export type UniswapV3Action =
  | 'swap'
  | 'unwrap_weth'
  | 'sweep_token'
  | 'refund_eth';

/** SwapRouter (with deadline) vs SwapRouter02 (without). */
export type UniswapV3AbiFamily = 'swap_router' | 'swap_router_02';

/** Whether the caller names the input amount or the output amount. */
export type UniswapV3Side = 'exact_in' | 'exact_out';

export type UniswapV3Decoded = {
  method: 'uniswap_v3';
  variant: UniswapV3Variant;
  signature: string;
  abiFamily: UniswapV3AbiFamily;
  action: UniswapV3Action;
  /** Null on unwrap / sweep / refund; those calls are not priced as a swap. */
  side: UniswapV3Side | null;
  /** True for the single-pool variants; false for packed multi-hop paths and payments. */
  isSingle: boolean;
  /** Token the caller pays. For exact-out packed paths this is the last hop. Null on refundETH. */
  tokenIn: string | null;
  /** Token the recipient receives. For exact-out packed paths this is the first hop. Null on refundETH. */
  tokenOut: string | null;
  /** Tokens in packed-path order (tokenIn first on exact-in, tokenOut first on exact-out). */
  path: string[];
  /** Pool fee (uint24) between consecutive path tokens. */
  fees: number[];
  /** Exact-in ERC-20 input. Null on exact-out and payments. */
  amountIn: bigint | null;
  /** Exact-in / unwrap / sweep minimum out. Null on exact-out and refundETH. */
  amountOutMin: bigint | null;
  /** Exact-out tokens the caller wants. Null on exact-in and payments. */
  amountOut: bigint | null;
  /** Exact-out maximum tokens in. Null on exact-in and payments. */
  amountInMax: bigint | null;
  /** Single-pool price limit. Null on packed multi-hop calls and payments. Zero means unused. */
  sqrtPriceLimitX96: bigint | null;
  recipient: string;
  /** SwapRouter only. SwapRouter02 leaves this null (deadline sits on multicall). */
  deadline: bigint | null;
  /** Swept ERC-20. Null on swaps, unwrap, and refundETH. */
  token: string | null;
  /** WithFee variants only. Null otherwise. */
  feeBips: bigint | null;
  /** WithFee variants only. Null otherwise. */
  feeRecipient: string | null;
};

type SwapCatalogKey = `${UniswapV3SwapVariant}:${UniswapV3AbiFamily}`;
type PaymentCatalogKey = `${UniswapV3PaymentVariant}:swap_router_02`;
type CatalogKey = SwapCatalogKey | PaymentCatalogKey;

const ABI_TEXT: Readonly<Record<SwapCatalogKey, string>> = Object.freeze({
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
    'unwrapWETH9:swap_router_02': 'unwrapWETH9(uint256,address)',
    'unwrapWETH9WithFee:swap_router_02':
      'unwrapWETH9WithFee(uint256,address,uint256,address)',
    'sweepToken:swap_router_02': 'sweepToken(address,uint256,address)',
    'sweepTokenWithFee:swap_router_02':
      'sweepTokenWithFee(address,uint256,address,uint256,address)',
    'refundETH:swap_router_02': 'refundETH()',
  });

const PAYMENT_ABI_TEXT: Readonly<Record<UniswapV3PaymentVariant, string>> =
  Object.freeze({
    unwrapWETH9:
      'function unwrapWETH9(uint256 amountMinimum, address recipient)',
    unwrapWETH9WithFee:
      'function unwrapWETH9WithFee(uint256 amountMinimum, address recipient, uint256 feeBips, address feeRecipient)',
    sweepToken:
      'function sweepToken(address token, uint256 amountMinimum, address recipient)',
    sweepTokenWithFee:
      'function sweepTokenWithFee(address token, uint256 amountMinimum, address recipient, uint256 feeBips, address feeRecipient)',
    refundETH: 'function refundETH()',
  });

type CatalogEntry = {
  variant: UniswapV3Variant;
  abiFamily: UniswapV3AbiFamily;
  item: AbiFunction;
};

function buildCatalog(): Map<string, CatalogEntry> {
  const bySelector = new Map<string, CatalogEntry>();
  for (const key of Object.keys(ABI_TEXT) as SwapCatalogKey[]) {
    const [variant, abiFamily] = key.split(':') as [
      UniswapV3SwapVariant,
      UniswapV3AbiFamily,
    ];
    const item = parseAbi([ABI_TEXT[key]])[0] as AbiFunction;
    bySelector.set(toFunctionSelector(item), { variant, abiFamily, item });
  }
  for (const variant of Object.keys(PAYMENT_ABI_TEXT) as UniswapV3PaymentVariant[]) {
    const item = parseAbi([PAYMENT_ABI_TEXT[variant]])[0] as AbiFunction;
    bySelector.set(toFunctionSelector(item), {
      variant,
      abiFamily: 'swap_router_02',
      item,
    });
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
export function uniswapV3Side(variant: UniswapV3Variant): UniswapV3Side | null {
  if (variant === 'exactOutputSingle' || variant === 'exactOutput') {
    return 'exact_out';
  }
  if (variant === 'exactInputSingle' || variant === 'exactInput') {
    return 'exact_in';
  }
  return null;
}

/** True when the entry point is a single-pool swap. */
export function uniswapV3IsSingle(variant: UniswapV3Variant): boolean {
  return variant === 'exactInputSingle' || variant === 'exactOutputSingle';
}

/** Swap vs leftover unwrap, token sweep, or ETH refund. */
export function uniswapV3Action(variant: UniswapV3Variant): UniswapV3Action {
  switch (variant) {
    case 'unwrapWETH9':
    case 'unwrapWETH9WithFee':
      return 'unwrap_weth';
    case 'sweepToken':
    case 'sweepTokenWithFee':
      return 'sweep_token';
    case 'refundETH':
      return 'refund_eth';
    default:
      return 'swap';
  }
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

type SwapFields = Pick<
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
  | 'token'
  | 'feeBips'
  | 'feeRecipient'
>;

const EMPTY_PAYMENT: Pick<SwapFields, 'token' | 'feeBips' | 'feeRecipient'> = {
  token: null,
  feeBips: null,
  feeRecipient: null,
};

function asFeeBips(value: bigint | number): bigint {
  const n = asBigint(value);
  if (n < 0n || n > BigInt(MAX_UNISWAP_V3_FEE_BIPS)) {
    throw new Error(
      `feeBips ${n} is not a Uniswap periphery fee (0–${MAX_UNISWAP_V3_FEE_BIPS})`
    );
  }
  return n;
}

function fieldsFor(
  variant: UniswapV3SwapVariant,
  abiFamily: UniswapV3AbiFamily,
  params: ParamBag
): SwapFields {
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
      ...EMPTY_PAYMENT,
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
    ...EMPTY_PAYMENT,
  };
}

function paymentFields(
  variant: UniswapV3PaymentVariant,
  args: readonly unknown[]
): SwapFields {
  const emptySwap = {
    path: [] as string[],
    fees: [] as number[],
    amountIn: null,
    amountOut: null,
    amountInMax: null,
    sqrtPriceLimitX96: null,
    deadline: null,
  };
  switch (variant) {
    case 'unwrapWETH9': {
      if (args.length < 2) throw new Error('Missing unwrapWETH9 arguments');
      const amountOutMin = asBigint(args[0] as bigint | number);
      const recipient = asAddress(String(args[1]));
      return {
        ...emptySwap,
        tokenIn: WETH9,
        tokenOut: null,
        amountOutMin,
        recipient,
        ...EMPTY_PAYMENT,
      };
    }
    case 'unwrapWETH9WithFee': {
      if (args.length < 4) {
        throw new Error('Missing unwrapWETH9WithFee arguments');
      }
      const amountOutMin = asBigint(args[0] as bigint | number);
      const recipient = asAddress(String(args[1]));
      const feeBips = asFeeBips(args[2] as bigint | number);
      const feeRecipient = asAddress(String(args[3]));
      return {
        ...emptySwap,
        tokenIn: WETH9,
        tokenOut: null,
        amountOutMin,
        recipient,
        token: null,
        feeBips,
        feeRecipient,
      };
    }
    case 'sweepToken': {
      if (args.length < 3) throw new Error('Missing sweepToken arguments');
      const token = asAddress(String(args[0]));
      const amountOutMin = asBigint(args[1] as bigint | number);
      const recipient = asAddress(String(args[2]));
      return {
        ...emptySwap,
        tokenIn: token,
        tokenOut: token,
        amountOutMin,
        recipient,
        token,
        feeBips: null,
        feeRecipient: null,
      };
    }
    case 'sweepTokenWithFee': {
      if (args.length < 5) {
        throw new Error('Missing sweepTokenWithFee arguments');
      }
      const token = asAddress(String(args[0]));
      const amountOutMin = asBigint(args[1] as bigint | number);
      const recipient = asAddress(String(args[2]));
      const feeBips = asFeeBips(args[3] as bigint | number);
      const feeRecipient = asAddress(String(args[4]));
      return {
        ...emptySwap,
        tokenIn: token,
        tokenOut: token,
        amountOutMin,
        recipient,
        token,
        feeBips,
        feeRecipient,
      };
    }
    case 'refundETH':
      return {
        ...emptySwap,
        tokenIn: null,
        tokenOut: null,
        amountOutMin: null,
        recipient: '0x0000000000000000000000000000000000000000',
        ...EMPTY_PAYMENT,
      };
  }
}

/**
 * Decode a Uniswap V3 SwapRouter / SwapRouter02 swap or periphery payment,
 * or null when the selector is not a known ABI. Throws when the selector
 * matches but the arguments are malformed or a packed path is too short
 * or too long.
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
  const signature = UNISWAP_V3_SIGNATURES[`${variant}:${abiFamily}` as CatalogKey];
  const action = uniswapV3Action(variant);
  try {
    const decoded = decodeFunctionData({
      abi: CATALOG_ABI,
      data: `0x${hex}` as Hex,
    });
    const args = (decoded.args ?? []) as readonly unknown[];
    const fields =
      action === 'swap'
        ? fieldsFor(variant as UniswapV3SwapVariant, abiFamily, asParams(args[0]))
        : paymentFields(variant as UniswapV3PaymentVariant, args);
    return {
      method: 'uniswap_v3',
      variant,
      signature,
      abiFamily,
      action,
      side: uniswapV3Side(variant),
      isSingle: uniswapV3IsSingle(variant),
      ...fields,
    };
  } catch (err) {
    if (
      err instanceof Error &&
      /Packed path|uint24|Missing |feeBips /.test(err.message)
    ) {
      throw err;
    }
    throw new Error(`Malformed arguments for ${signature}`);
  }
}

/**
 * True when an exact-in swap would go through at any price:
 * `amountOutMinimum` is zero. Exact-out swaps and leftover unwrap / sweep
 * / refund calls name other amounts, so they are never this.
 */
export function uniswapV3AcceptsZeroOutput(decoded: UniswapV3Decoded): boolean {
  return decoded.action === 'swap' && decoded.amountOutMin === 0n;
}
