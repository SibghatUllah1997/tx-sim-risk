import {
  decodeFunctionData,
  parseAbi,
  toFunctionSelector,
  type AbiFunction,
  type Hex,
} from 'viem';
import { isHexString, isZeroAddress, stripHexPrefix } from './hex';

/** Router calls with more pair swaps than this are rejected. */
export const MAX_SUDOSWAP_SWAPS = 64;

/** Calls with more token ids than this in one pair swap are rejected. */
export const MAX_SUDOSWAP_NFT_IDS = 256;

/** Risk id when an NFT sale accepts any output amount. */
export const SUDOSWAP_ZERO_MIN_OUTPUT_RISK = 'sudoswap_zero_min_output';

/** Sudoswap LSSVMRouter on Ethereum mainnet. */
export const SUDOSWAP_ROUTER = '0x2b2e8cda09bba9660dca5cb6233787738ad68329';

/** Which LSSVMRouter entry point the calldata used. */
export type SudoswapVariant =
  | 'swapETHForAnyNFTs'
  | 'swapETHForSpecificNFTs'
  | 'swapNFTsForToken'
  | 'swapERC20ForSpecificNFTs'
  | 'robustSwapETHForSpecificNFTs'
  | 'robustSwapNFTsForToken';

/** Whether the sender is buying NFTs from pairs or selling NFTs into them. */
export type SudoswapDirection = 'buy' | 'sell';

export type SudoswapSwap = {
  pair: string;
  /** Specific token ids; empty for the "any NFT" variant. */
  nftIds: bigint[];
  /** Number of NFTs when the router picks them (`swapETHForAnyNFTs`). */
  numItems: bigint | null;
  /** Per-pair price cap (`maxCost`) on a robust buy. */
  maxCost: bigint | null;
  /** Per-pair price floor (`minOutput`) on a robust sell. */
  minOutput: bigint | null;
};

export type SudoswapDecoded = {
  method: 'sudoswap';
  variant: SudoswapVariant;
  signature: string;
  direction: SudoswapDirection;
  swaps: SudoswapSwap[];
  /** Where leftover ETH goes after a buy. */
  ethRecipient: string | null;
  /** Who receives the NFTs on a buy. */
  nftRecipient: string | null;
  /** Who receives the payment on a sell. */
  tokenRecipient: string | null;
  /** ERC-20 the buyer spends (`swapERC20ForSpecificNFTs`). */
  inputAmount: bigint | null;
  /** Whole-call price floor on `swapNFTsForToken`. */
  minOutput: bigint | null;
  deadline: bigint;
};

const SWAP_ANY = '(address pair, uint256 numItems)';
const SWAP_SPECIFIC = '(address pair, uint256[] nftIds)';
const ROBUST_BUY = `(${SWAP_SPECIFIC} swapInfo, uint256 maxCost)`;
const ROBUST_SELL = `(${SWAP_SPECIFIC} swapInfo, uint256 minOutput)`;

const ABI_TEXT: Readonly<Record<SudoswapVariant, string>> = Object.freeze({
  swapETHForAnyNFTs: `function swapETHForAnyNFTs(${SWAP_ANY}[] swapList, address ethRecipient, address nftRecipient, uint256 deadline)`,
  swapETHForSpecificNFTs: `function swapETHForSpecificNFTs(${SWAP_SPECIFIC}[] swapList, address ethRecipient, address nftRecipient, uint256 deadline)`,
  swapNFTsForToken: `function swapNFTsForToken(${SWAP_SPECIFIC}[] swapList, uint256 minOutput, address tokenRecipient, uint256 deadline)`,
  swapERC20ForSpecificNFTs: `function swapERC20ForSpecificNFTs(${SWAP_SPECIFIC}[] swapList, uint256 inputAmount, address nftRecipient, uint256 deadline)`,
  robustSwapETHForSpecificNFTs: `function robustSwapETHForSpecificNFTs(${ROBUST_BUY}[] swapList, address ethRecipient, address nftRecipient, uint256 deadline)`,
  robustSwapNFTsForToken: `function robustSwapNFTsForToken(${ROBUST_SELL}[] swapList, address tokenRecipient, uint256 deadline)`,
});

/** Canonical ABI signatures, keyed by variant. */
export const SUDOSWAP_SIGNATURES: Readonly<Record<SudoswapVariant, string>> =
  Object.freeze({
    swapETHForAnyNFTs:
      'swapETHForAnyNFTs((address,uint256)[],address,address,uint256)',
    swapETHForSpecificNFTs:
      'swapETHForSpecificNFTs((address,uint256[])[],address,address,uint256)',
    swapNFTsForToken:
      'swapNFTsForToken((address,uint256[])[],uint256,address,uint256)',
    swapERC20ForSpecificNFTs:
      'swapERC20ForSpecificNFTs((address,uint256[])[],uint256,address,uint256)',
    robustSwapETHForSpecificNFTs:
      'robustSwapETHForSpecificNFTs(((address,uint256[]),uint256)[],address,address,uint256)',
    robustSwapNFTsForToken:
      'robustSwapNFTsForToken(((address,uint256[]),uint256)[],address,uint256)',
  });

type CatalogEntry = {
  variant: SudoswapVariant;
  item: AbiFunction;
};

function buildCatalog(): Map<string, CatalogEntry> {
  const bySelector = new Map<string, CatalogEntry>();
  for (const variant of Object.keys(ABI_TEXT) as SudoswapVariant[]) {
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

/** Which way the sender's NFTs move for a given entry point. */
export function sudoswapDirection(variant: SudoswapVariant): SudoswapDirection {
  return variant === 'swapNFTsForToken' || variant === 'robustSwapNFTsForToken'
    ? 'sell'
    : 'buy';
}

/**
 * True when `address` is a named pair or recipient, not the implicit zero
 * address.
 */
export function isSudoswapNamedAddress(
  address: string | null | undefined
): address is string {
  if (!address) return false;
  return !isZeroAddress(address);
}

type RawSwap = {
  pair: string;
  nftIds?: readonly bigint[];
  numItems?: bigint;
};

type RawRobust = {
  swapInfo: RawSwap;
  maxCost?: bigint;
  minOutput?: bigint;
};

function parseSwap(
  raw: RawSwap,
  extra: { maxCost?: bigint; minOutput?: bigint }
): SudoswapSwap {
  const ids = raw.nftIds ?? [];
  if (ids.length > MAX_SUDOSWAP_NFT_IDS) {
    throw new Error(
      `Pair swap lists ${ids.length} token ids; the limit is ${MAX_SUDOSWAP_NFT_IDS}`
    );
  }
  return {
    pair: asAddress(raw.pair),
    nftIds: [...ids],
    numItems: raw.numItems ?? null,
    maxCost: extra.maxCost ?? null,
    minOutput: extra.minOutput ?? null,
  };
}

/**
 * Decode an LSSVMRouter swap, or null when the selector is not a known
 * Sudoswap router ABI. Throws when the selector matches but the arguments
 * are malformed or a list is too long.
 */
export function decodeSudoswap(data: string): SudoswapDecoded | null {
  if (!isHexString(data)) {
    throw new Error('Invalid hex data');
  }
  const hex = stripHexPrefix(data).toLowerCase();
  if (hex.length < 8) return null;
  const selector = `0x${hex.slice(0, 8)}`;
  const entry = CATALOG.get(selector);
  if (!entry) return null;

  const variant = entry.variant;
  const signature = SUDOSWAP_SIGNATURES[variant];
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

  const list = args[0] as readonly (RawSwap | RawRobust)[];
  if (list.length > MAX_SUDOSWAP_SWAPS) {
    throw new Error(
      `Call has ${list.length} pair swaps; the limit is ${MAX_SUDOSWAP_SWAPS}`
    );
  }
  const swaps = list.map((item) =>
    'swapInfo' in item
      ? parseSwap(item.swapInfo, item)
      : parseSwap(item, {})
  );

  const base = {
    method: 'sudoswap' as const,
    variant,
    signature,
    direction: sudoswapDirection(variant),
    swaps,
    ethRecipient: null,
    nftRecipient: null,
    tokenRecipient: null,
    inputAmount: null,
    minOutput: null,
  };

  switch (variant) {
    case 'swapETHForAnyNFTs':
    case 'swapETHForSpecificNFTs':
    case 'robustSwapETHForSpecificNFTs':
      return {
        ...base,
        ethRecipient: asAddress(args[1] as string),
        nftRecipient: asAddress(args[2] as string),
        deadline: args[3] as bigint,
      };
    case 'swapERC20ForSpecificNFTs':
      return {
        ...base,
        inputAmount: args[1] as bigint,
        nftRecipient: asAddress(args[2] as string),
        deadline: args[3] as bigint,
      };
    case 'swapNFTsForToken':
      return {
        ...base,
        minOutput: args[1] as bigint,
        tokenRecipient: asAddress(args[2] as string),
        deadline: args[3] as bigint,
      };
    case 'robustSwapNFTsForToken':
      return {
        ...base,
        tokenRecipient: asAddress(args[1] as string),
        deadline: args[2] as bigint,
      };
  }
}

/**
 * True when a sale would go through at any price: the whole-call
 * `minOutput` is zero, or any robust pair swap has a zero `minOutput`.
 */
export function sudoswapAcceptsZeroOutput(decoded: SudoswapDecoded): boolean {
  if (decoded.direction !== 'sell') return false;
  if (decoded.minOutput !== null) return decoded.minOutput === 0n;
  return decoded.swaps.some((swap) => swap.minOutput === 0n);
}
