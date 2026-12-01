import {
  decodeFunctionData,
  parseAbi,
  toFunctionSelector,
  type AbiFunction,
  type Hex,
} from 'viem';
import { isHexString, isZeroAddress, stripHexPrefix } from './hex';

/** Fee lists larger than this are rejected. */
export const MAX_BLUR_FEES = 32;

/** Risk id when an approval or permit is tucked inside extraParams or extraSignature. */
export const BLUR_HIDDEN_GRANT_RISK = 'blur_hidden_grant';

/** Official Blur Exchange on Ethereum mainnet. */
export const BLUR_EXCHANGE = '0x000000000000ad05ccc4f10045630fb830b95127';

/** Which Blur Exchange ABI the calldata used. */
export type BlurVariant = 'execute';

/**
 * Blur `Side`. Values outside 0–1 stay `unknown` so a newer side still
 * decodes.
 */
export type BlurSideKind = 'buy' | 'sell' | 'unknown';

export const BLUR_SIDE_KINDS: readonly BlurSideKind[] = Object.freeze([
  'buy',
  'sell',
]);

/**
 * Blur `SignatureVersion`. Values outside 0–1 stay `unknown`.
 */
export type BlurSignatureVersionKind = 'single' | 'bulk' | 'unknown';

export const BLUR_SIGNATURE_VERSION_KINDS: readonly BlurSignatureVersionKind[] =
  Object.freeze(['single', 'bulk']);

export type BlurFee = {
  rate: number;
  recipient: string;
};

export type BlurOrder = {
  trader: string;
  side: number;
  sideKind: BlurSideKind;
  matchingPolicy: string;
  collection: string;
  tokenId: bigint;
  amount: bigint;
  paymentToken: string;
  price: bigint;
  listingTime: bigint;
  expirationTime: bigint;
  fees: BlurFee[];
  salt: bigint;
  extraParams: string;
};

export type BlurInput = {
  role: 'sell' | 'buy';
  order: BlurOrder;
  v: number;
  r: string;
  s: string;
  extraSignature: string;
  signatureVersion: number;
  signatureVersionKind: BlurSignatureVersionKind;
  blockNumber: bigint;
};

export type BlurDecoded = {
  method: 'blur';
  variant: BlurVariant;
  signature: string;
  sell: BlurInput;
  buy: BlurInput;
};

const ORDER =
  '(address trader, uint8 side, address matchingPolicy, address collection, uint256 tokenId, uint256 amount, address paymentToken, uint256 price, uint256 listingTime, uint256 expirationTime, (uint16 rate, address recipient)[] fees, uint256 salt, bytes extraParams)';
const INPUT = `(${ORDER} order, uint8 v, bytes32 r, bytes32 s, bytes extraSignature, uint8 signatureVersion, uint256 blockNumber)`;

const ABI_TEXT: Readonly<Record<BlurVariant, string>> = Object.freeze({
  execute: `function execute(${INPUT} sell, ${INPUT} buy)`,
});

/** Canonical ABI signatures, keyed by variant. */
export const BLUR_SIGNATURES: Readonly<Record<BlurVariant, string>> =
  Object.freeze({
    execute:
      'execute(((address,uint8,address,address,uint256,uint256,address,uint256,uint256,uint256,(uint16,address)[],uint256,bytes),uint8,bytes32,bytes32,bytes,uint8,uint256),((address,uint8,address,address,uint256,uint256,address,uint256,uint256,uint256,(uint16,address)[],uint256,bytes),uint8,bytes32,bytes32,bytes,uint8,uint256))',
  });

type CatalogEntry = {
  variant: BlurVariant;
  item: AbiFunction;
};

function buildCatalog(): Map<string, CatalogEntry> {
  const bySelector = new Map<string, CatalogEntry>();
  for (const variant of Object.keys(ABI_TEXT) as BlurVariant[]) {
    const item = parseAbi([ABI_TEXT[variant]])[0] as AbiFunction;
    bySelector.set(toFunctionSelector(item), { variant, item });
  }
  return bySelector;
}

const CATALOG = buildCatalog();
const CATALOG_ABI = Array.from(CATALOG.values()).map((entry) => entry.item);

function asHex(value: string): string {
  const hex = stripHexPrefix(value).toLowerCase();
  return hex.length === 0 ? '0x' : `0x${hex}`;
}

function asAddress(value: string): string {
  return `0x${stripHexPrefix(value).toLowerCase()}`;
}

function asBigint(value: bigint | number): bigint {
  return typeof value === 'bigint' ? value : BigInt(value);
}

function asUint(value: bigint | number, signature: string): number {
  const n = typeof value === 'bigint' ? Number(value) : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > Number.MAX_SAFE_INTEGER) {
    throw new Error(`Malformed arguments for ${signature}`);
  }
  return n;
}

function packedWord(value: string): string {
  return `0x${stripHexPrefix(value).toLowerCase().padStart(64, '0')}`;
}

/** Map a Blur `Side` byte onto a stable kind. */
export function blurSideKind(side: number): BlurSideKind {
  return BLUR_SIDE_KINDS[side] ?? 'unknown';
}

/** Map a Blur `SignatureVersion` byte onto a stable kind. */
export function blurSignatureVersionKind(
  version: number
): BlurSignatureVersionKind {
  return BLUR_SIGNATURE_VERSION_KINDS[version] ?? 'unknown';
}

/**
 * True when `address` is a named trader or fee recipient, not the
 * implicit zero address used for "none".
 */
export function isBlurNamedAddress(
  address: string | null | undefined
): address is string {
  if (!address) return false;
  return !isZeroAddress(address);
}

type RawFee = {
  rate: bigint | number;
  recipient: string;
};

type RawOrder = {
  trader: string;
  side: bigint | number;
  matchingPolicy: string;
  collection: string;
  tokenId: bigint | number;
  amount: bigint | number;
  paymentToken: string;
  price: bigint | number;
  listingTime: bigint | number;
  expirationTime: bigint | number;
  fees: readonly RawFee[];
  salt: bigint | number;
  extraParams: string;
};

type RawInput = {
  order: RawOrder;
  v: bigint | number;
  r: string;
  s: string;
  extraSignature: string;
  signatureVersion: bigint | number;
  blockNumber: bigint | number;
};

function parseFees(raw: readonly RawFee[], signature: string): BlurFee[] {
  if (raw.length > MAX_BLUR_FEES) {
    throw new Error(
      `Order has ${raw.length} fees; the limit is ${MAX_BLUR_FEES}`
    );
  }
  return raw.map((fee) => ({
    rate: asUint(fee.rate, signature),
    recipient: asAddress(fee.recipient),
  }));
}

function parseOrder(raw: RawOrder, signature: string): BlurOrder {
  const side = asUint(raw.side, signature);
  return {
    trader: asAddress(raw.trader),
    side,
    sideKind: blurSideKind(side),
    matchingPolicy: asAddress(raw.matchingPolicy),
    collection: asAddress(raw.collection),
    tokenId: asBigint(raw.tokenId),
    amount: asBigint(raw.amount),
    paymentToken: asAddress(raw.paymentToken),
    price: asBigint(raw.price),
    listingTime: asBigint(raw.listingTime),
    expirationTime: asBigint(raw.expirationTime),
    fees: parseFees(raw.fees, signature),
    salt: asBigint(raw.salt),
    extraParams: asHex(raw.extraParams),
  };
}

function parseInput(
  role: 'sell' | 'buy',
  raw: RawInput,
  signature: string
): BlurInput {
  const signatureVersion = asUint(raw.signatureVersion, signature);
  return {
    role,
    order: parseOrder(raw.order, signature),
    v: asUint(raw.v, signature),
    r: packedWord(raw.r),
    s: packedWord(raw.s),
    extraSignature: asHex(raw.extraSignature),
    signatureVersion,
    signatureVersionKind: blurSignatureVersionKind(signatureVersion),
    blockNumber: asBigint(raw.blockNumber),
  };
}

/**
 * Decode Blur Exchange `execute`, or null when the selector is not a
 * known Blur fill ABI. Throws when the selector matches but the
 * arguments are malformed or a fee list is too long.
 */
export function decodeBlur(data: string): BlurDecoded | null {
  if (!isHexString(data)) {
    throw new Error('Invalid hex data');
  }
  const hex = stripHexPrefix(data).toLowerCase();
  if (hex.length < 8) return null;
  const selector = `0x${hex.slice(0, 8)}`;
  const entry = CATALOG.get(selector);
  if (!entry) return null;

  const signature = BLUR_SIGNATURES[entry.variant];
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
    method: 'blur',
    variant: entry.variant,
    signature,
    sell: parseInput('sell', args[0] as RawInput, signature),
    buy: parseInput('buy', args[1] as RawInput, signature),
  };
}
