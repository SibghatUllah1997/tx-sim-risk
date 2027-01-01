import { hashTypedData, type Hex } from 'viem';
import {
  MAX_UINT256,
  isEffectivelyForever,
  isEffectivelyUnlimited,
  isZeroAddress,
} from './hex';
import type { SafeDecoded } from './safe';
import {
  seaportItemKind,
  type SeaportConsiderationItem,
  type SeaportOfferItem,
} from './seaport';

/**
 * EIP-712 messages a wallet asks its owner to sign. A signature on one of
 * these can hand over tokens without any transaction from the signer, so
 * there is no calldata for the other decoders to look at.
 */
export type TypedDataKind =
  | 'erc20_permit'
  | 'permit2_allowance'
  | 'permit2_transfer'
  | 'seaport_order'
  | 'safe_tx'
  | 'erc3009_transfer'
  | 'erc3009_cancel'
  | 'nft_permit'
  | 'unknown';

/** What the spender may do with the signature. */
export type TypedDataGrantKind = 'allowance' | 'transfer' | 'nft' | 'nft_all';

export type TypedDataGrant = {
  kind: TypedDataGrantKind;
  /** Null when an ERC-20 permit has no `verifyingContract` in its domain. */
  token: string | null;
  spender: string;
  /** For `nft_all`, 1 grants the whole collection and 0 takes it back. */
  amount: bigint;
  /** The one token of an `nft` grant. Null for everything else. */
  tokenId: bigint | null;
  /** When a Permit2 allowance ends. Null for everything else. */
  expiration: bigint | null;
  /** Last moment the signature can be submitted. */
  deadline: bigint;
  isUnlimited: boolean;
  hasNoExpiry: boolean;
};

/** One Seaport order. A bulk signature covers several. */
export type TypedDataOrder = {
  /** Where it sits in the message, for example `tree[0][1]`. Empty at the top. */
  path: string;
  offerer: string;
  zone: string;
  offer: SeaportOfferItem[];
  consideration: SeaportConsiderationItem[];
  startTime: bigint;
  endTime: bigint;
  /** False when nothing worth having goes back to the offerer. */
  paysOfferer: boolean;
};

/**
 * An EIP-3009 transfer. The signature is the whole payment: somebody else
 * submits it, and the owner needs no ETH and sends no transaction.
 */
export type TypedDataPayment = {
  token: string | null;
  from: string;
  to: string;
  amount: bigint;
  validAfter: bigint;
  validBefore: bigint;
  /** `ReceiveWithAuthorization` only works when the recipient submits it. */
  submitter: 'anyone' | 'recipient';
};

export type TypedDataDomain = {
  name: string | null;
  version: string | null;
  chainId: bigint | null;
  verifyingContract: string | null;
  salt: string | null;
};

export type TypedDataDecoded = {
  method: 'typed_data';
  kind: TypedDataKind;
  primaryType: string;
  /** The EIP-712 `encodeType` string, which is what a contract checks. */
  typeString: string;
  domain: TypedDataDomain;
  /** The 32 bytes that get signed, to compare with a hardware wallet. */
  digest: string;
  /** Token owner, when the message names one. */
  owner: string | null;
  grants: TypedDataGrant[];
  orders: TypedDataOrder[];
  payment: TypedDataPayment | null;
  /** The transaction that owners of a Safe approve with this signature. */
  safeTx: SafeDecoded | null;
  /**
   * Type of the extra field in a Permit2 witness transfer. The transfer is
   * checked, what the witness means to the spender is not.
   */
  witnessType: string | null;
  /** Fields that are shown in the JSON but are not part of what is signed. */
  unsignedFields: string[];
};

/** Risk id when the type of a signed message is not one the rules know. */
export const UNCHECKED_SIGNATURE_RISK = 'unchecked_signature';

/** Risk id when the JSON has fields that the signature does not cover. */
export const TYPED_DATA_UNSIGNED_FIELDS_RISK = 'typed_data_unsigned_fields';

/** Risk id when the signed domain names no chain. */
export const TYPED_DATA_ANY_CHAIN_RISK = 'typed_data_any_chain';

/** Risk id when a signed Seaport order pays its offerer nothing. */
export const SEAPORT_UNPAID_ORDER_RISK = 'seaport_unpaid_order';

/**
 * A price of this many base units or fewer counts as nothing. Phishing pages
 * ask for 1 wei instead of 0, because some wallets only warn about 0.
 */
export const DUST_PRICE = 100n;

/** Nesting deeper than this is refused. A full Seaport bulk tree needs 25. */
const MAX_DEPTH = 32;

type Field = { name: string; type: string };
type Types = ReadonlyMap<string, readonly Field[]>;
type Struct = { [name: string]: Value };
type Value = bigint | boolean | string | Value[] | Struct;

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const ARRAY = /^(.*)\[(\d*)\]$/;
const INTEGER = /^(u?)int(\d+)$/;
const FIXED_BYTES = /^bytes(\d+)$/;

/** Types a contract hashes for itself. The signature only fits if they match. */
const EIP2612 =
  'Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)';
const DAI =
  'Permit(address holder,address spender,uint256 nonce,uint256 expiry,bool allowed)';
/** ERC-4494, which Uniswap positions use, and the collection-wide version in v4. */
const NFT_PERMIT =
  'Permit(address spender,uint256 tokenId,uint256 nonce,uint256 deadline)';
const NFT_PERMIT_ALL =
  'PermitForAll(address operator,bool approved,uint256 nonce,uint256 deadline)';
const SAFE_TX =
  'SafeTx(address to,uint256 value,bytes data,uint8 operation,uint256 safeTxGas,uint256 baseGas,uint256 gasPrice,address gasToken,address refundReceiver,uint256 nonce)';
const AUTHORIZATION =
  'WithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)';
const PERMIT_DETAILS =
  'PermitDetails(address token,uint160 amount,uint48 expiration,uint48 nonce)';
const TOKEN_PERMISSIONS = 'TokenPermissions(address token,uint256 amount)';
const SEAPORT_ITEMS =
  'ConsiderationItem(uint8 itemType,address token,uint256 identifierOrCriteria,uint256 startAmount,uint256 endAmount,address recipient)' +
  'OfferItem(uint8 itemType,address token,uint256 identifierOrCriteria,uint256 startAmount,uint256 endAmount)';
const SEAPORT_ORDER =
  'OrderComponents(address offerer,address zone,OfferItem[] offer,ConsiderationItem[] consideration,uint8 orderType,uint256 startTime,uint256 endTime,bytes32 zoneHash,uint256 salt,bytes32 conduitKey,uint256 counter)';

const KINDS: ReadonlyMap<string, TypedDataKind> = new Map([
  [EIP2612, 'erc20_permit'],
  [DAI, 'erc20_permit'],
  [NFT_PERMIT, 'nft_permit'],
  [NFT_PERMIT_ALL, 'nft_permit'],
  [SAFE_TX, 'safe_tx'],
  [`Transfer${AUTHORIZATION}`, 'erc3009_transfer'],
  [`Receive${AUTHORIZATION}`, 'erc3009_transfer'],
  ['CancelAuthorization(address authorizer,bytes32 nonce)', 'erc3009_cancel'],
  [
    `PermitSingle(PermitDetails details,address spender,uint256 sigDeadline)${PERMIT_DETAILS}`,
    'permit2_allowance',
  ],
  [
    `PermitBatch(PermitDetails[] details,address spender,uint256 sigDeadline)${PERMIT_DETAILS}`,
    'permit2_allowance',
  ],
  [
    `PermitTransferFrom(TokenPermissions permitted,address spender,uint256 nonce,uint256 deadline)${TOKEN_PERMISSIONS}`,
    'permit2_transfer',
  ],
  [
    `PermitBatchTransferFrom(TokenPermissions[] permitted,address spender,uint256 nonce,uint256 deadline)${TOKEN_PERMISSIONS}`,
    'permit2_transfer',
  ],
  [`${SEAPORT_ORDER}${SEAPORT_ITEMS}`, 'seaport_order'],
]);

/** Permit2 lets the spender name the last field, so only the start is fixed. */
const WITNESS_PREFIXES = [
  'PermitWitnessTransferFrom(TokenPermissions permitted,address spender,uint256 nonce,uint256 deadline,',
  'PermitBatchWitnessTransferFrom(TokenPermissions[] permitted,address spender,uint256 nonce,uint256 deadline,',
];

const BULK_ORDER = /^BulkOrder\(OrderComponents(?:\[2\]){1,24} tree\)/;

function has(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for text that can only be typed data: neither hex nor base64 has a `{`. */
export function isTypedDataInput(input: string | null | undefined): boolean {
  return input != null && input.trimStart().startsWith('{');
}

function parseTypes(input: unknown): Types {
  if (!isRecord(input)) throw new Error('typed data needs a "types" object');
  const types = new Map<string, readonly Field[]>();
  for (const [name, fields] of Object.entries(input)) {
    if (!Array.isArray(fields)) {
      throw new Error(`typed data: types.${name} must be a list of fields`);
    }
    const seen = new Set<string>();
    const parsed = fields.map((field): Field => {
      // A name such as `a,address b` could otherwise spell out a known type
      // string while the message holds different fields.
      if (
        !isRecord(field) ||
        typeof field.name !== 'string' ||
        typeof field.type !== 'string' ||
        !IDENTIFIER.test(field.name) ||
        seen.has(field.name)
      ) {
        throw new Error(`typed data: types.${name} has an invalid field`);
      }
      seen.add(field.name);
      return { name: field.name, type: field.type };
    });
    types.set(name, parsed);
  }
  return types;
}

function baseType(type: string): string {
  const bracket = type.indexOf('[');
  return bracket === -1 ? type : type.slice(0, bracket);
}

/** `Primary(type name,…)` followed by every struct it uses, sorted by name. */
function encodeType(primaryType: string, types: Types): string {
  const used = new Set<string>();
  const queue = [primaryType];
  while (queue.length > 0) {
    const name = queue.pop()!;
    if (used.has(name)) continue;
    used.add(name);
    for (const field of types.get(name)!) {
      const base = baseType(field.type);
      if (types.has(base)) queue.push(base);
    }
  }
  used.delete(primaryType);
  return [primaryType, ...[...used].sort()]
    .map((name) => {
      const fields = types.get(name)!.map((field) => `${field.type} ${field.name}`);
      return `${name}(${fields.join(',')})`;
    })
    .join('');
}

function readInteger(value: unknown, path: string): bigint {
  if (typeof value === 'number') {
    // JSON.parse has already rounded it, so the real amount is gone.
    if (!Number.isSafeInteger(value)) {
      throw new Error(
        `typed data: ${path} is too large for a JSON number; put it in quotes`
      );
    }
    return BigInt(value);
  }
  if (typeof value === 'string' && /^(?:-?\d+|0x[0-9a-fA-F]+)$/.test(value)) {
    return BigInt(value);
  }
  throw new Error(`typed data: ${path} is not a whole number`);
}

function readHex(value: unknown, bytes: number | null, path: string): string {
  if (typeof value === 'string' && /^0x(?:[0-9a-fA-F]{2})*$/.test(value)) {
    if (bytes === null || value.length === 2 + bytes * 2) return value.toLowerCase();
  }
  const what = bytes === null ? 'hex bytes' : `${bytes} hex bytes`;
  throw new Error(`typed data: ${path} is not ${what}`);
}

/**
 * Read `value` as `type`, the way a wallet does before hashing. Only fields
 * that the type lists are read, and anything else in the JSON is collected in
 * `unsigned`, so no rule can be fooled by a field that is only for show.
 */
function readValue(
  type: string,
  value: unknown,
  path: string,
  types: Types,
  unsigned: string[],
  depth = 0
): Value {
  if (depth > MAX_DEPTH) throw new Error(`typed data: ${path} is nested too deep`);
  const array = ARRAY.exec(type);
  if (array) {
    if (!Array.isArray(value)) throw new Error(`typed data: ${path} is not a list`);
    if (array[2] !== '' && value.length !== Number(array[2])) {
      throw new Error(`typed data: ${path} must have ${array[2]} entries`);
    }
    return value.map((item, index) =>
      readValue(array[1]!, item, `${path}[${index}]`, types, unsigned, depth + 1)
    );
  }
  const fields = types.get(type);
  if (fields) {
    if (!isRecord(value)) throw new Error(`typed data: ${path} is not an object`);
    const out: Struct = Object.create(null);
    for (const field of fields) {
      if (!has(value, field.name)) {
        throw new Error(`typed data: ${path}.${field.name} is missing`);
      }
      out[field.name] = readValue(
        field.type,
        value[field.name],
        `${path}.${field.name}`,
        types,
        unsigned,
        depth + 1
      );
    }
    for (const key of Object.keys(value)) {
      if (!has(out, key)) unsigned.push(`${path}.${key}`);
    }
    return out;
  }
  if (type === 'address') return readHex(value, 20, path);
  if (type === 'bytes') return readHex(value, null, path);
  if (type === 'string' || type === 'bool') {
    if (typeof value === (type === 'bool' ? 'boolean' : 'string')) {
      return value as string | boolean;
    }
    throw new Error(`typed data: ${path} is not a ${type}`);
  }
  const fixed = FIXED_BYTES.exec(type);
  if (fixed) return readHex(value, Number(fixed[1]), path);
  const integer = INTEGER.exec(type);
  if (integer) {
    const parsed = readInteger(value, path);
    const bits = BigInt(integer[2]!);
    const max = 1n << (integer[1] ? bits : bits - 1n);
    if (parsed >= max || parsed < (integer[1] ? 0n : -max)) {
      throw new Error(`typed data: ${path} does not fit in ${type}`);
    }
    return parsed;
  }
  throw new Error(`typed data: ${path} has the unknown type "${type}"`);
}

/** The domain type from the JSON, or the fields that are there, in EIP order. */
function domainFields(types: Types, domain: Record<string, unknown>): readonly Field[] {
  const listed = types.get('EIP712Domain');
  if (listed) return listed;
  const standard: Field[] = [
    { name: 'name', type: 'string' },
    { name: 'version', type: 'string' },
    { name: 'chainId', type: 'uint256' },
    { name: 'verifyingContract', type: 'address' },
    { name: 'salt', type: 'bytes32' },
  ];
  return standard.filter((field) => has(domain, field.name));
}

function readDomain(values: Struct): TypedDataDomain {
  const text = (name: string): string | null =>
    typeof values[name] === 'string' ? values[name] : null;
  return {
    name: text('name'),
    version: text('version'),
    chainId: typeof values.chainId === 'bigint' ? values.chainId : null,
    verifyingContract: text('verifyingContract'),
    salt: text('salt'),
  };
}

function allowance(details: Struct, spender: string, deadline: bigint): TypedDataGrant {
  const amount = details.amount as bigint;
  const expiration = details.expiration as bigint;
  return {
    kind: 'allowance',
    token: details.token as string,
    spender,
    amount,
    tokenId: null,
    expiration,
    deadline,
    isUnlimited: isEffectivelyUnlimited(amount),
    hasNoExpiry: isEffectivelyForever(expiration) || isEffectivelyForever(deadline),
  };
}

function erc20Permit(message: Struct, token: string | null): TypedDataGrant {
  const isDai = 'allowed' in message;
  // DAI-style permits are all or nothing, and expiry 0 means never.
  const amount = isDai
    ? message.allowed
      ? MAX_UINT256
      : 0n
    : (message.value as bigint);
  const deadline = (isDai ? message.expiry : message.deadline) as bigint;
  return {
    kind: 'allowance',
    token,
    spender: message.spender as string,
    amount,
    tokenId: null,
    expiration: null,
    deadline,
    isUnlimited: isEffectivelyUnlimited(amount),
    hasNoExpiry: isEffectivelyForever(deadline) || (isDai && deadline === 0n),
  };
}

function nftPermit(message: Struct, token: string | null): TypedDataGrant {
  const isWholeCollection = 'approved' in message;
  const deadline = message.deadline as bigint;
  return {
    kind: isWholeCollection ? 'nft_all' : 'nft',
    token,
    spender: (isWholeCollection ? message.operator : message.spender) as string,
    amount: !isWholeCollection || message.approved ? 1n : 0n,
    tokenId: isWholeCollection ? null : (message.tokenId as bigint),
    expiration: null,
    deadline,
    isUnlimited: isWholeCollection && message.approved === true,
    hasNoExpiry: isEffectivelyForever(deadline),
  };
}

function signedPayment(
  message: Struct,
  token: string | null,
  primaryType: string
): TypedDataPayment {
  return {
    token,
    from: message.from as string,
    to: message.to as string,
    amount: message.value as bigint,
    validAfter: message.validAfter as bigint,
    validBefore: message.validBefore as bigint,
    submitter: primaryType.startsWith('Receive') ? 'recipient' : 'anyone',
  };
}

/** The same fields as `execTransaction`, before there are any signatures. */
function signedSafeTx(message: Struct): SafeDecoded {
  const operation = message.operation as bigint;
  if (operation > 1n) {
    throw new Error('typed data: message.operation must be 0 or 1');
  }
  return {
    method: 'safe_exec',
    variant: 'safe_tx',
    signature: SAFE_TX,
    to: message.to as string,
    value: message.value as bigint,
    data: message.data as string,
    operation: operation === 0n ? 'call' : 'delegatecall',
    safeTxGas: message.safeTxGas as bigint,
    baseGas: message.baseGas as bigint,
    gasPrice: message.gasPrice as bigint,
    gasToken: message.gasToken as string,
    refundReceiver: message.refundReceiver as string,
    signatures: null,
  };
}

function permit2Grants(message: Struct, kind: TypedDataKind): TypedDataGrant[] {
  const spender = message.spender as string;
  if (kind === 'permit2_allowance') {
    const details = [message.details as Struct | Struct[]].flat();
    return details.map((item) =>
      allowance(item, spender, message.sigDeadline as bigint)
    );
  }
  const deadline = message.deadline as bigint;
  const permitted = [message.permitted as Struct | Struct[]].flat();
  return permitted.map((item) => ({
    kind: 'transfer',
    token: item.token as string,
    spender,
    amount: item.amount as bigint,
    tokenId: null,
    expiration: null,
    deadline,
    isUnlimited: isEffectivelyUnlimited(item.amount as bigint),
    hasNoExpiry: isEffectivelyForever(deadline),
  }));
}

function orderItem(item: Struct, index: number): SeaportOfferItem {
  const itemType = Number(item.itemType);
  return {
    index,
    itemType,
    itemKind: seaportItemKind(itemType),
    token: item.token as string,
    identifier: item.identifierOrCriteria as bigint,
    startAmount: item.startAmount as bigint,
    endAmount: item.endAmount as bigint,
  };
}

/**
 * The least the offerer can end up with for this item. Amounts move from
 * start to end while the order is open, and the buyer picks the moment.
 */
function isRealPayment(item: SeaportConsiderationItem): boolean {
  const least = item.startAmount < item.endAmount ? item.startAmount : item.endAmount;
  const isCurrency = item.itemKind === 'native' || item.itemKind === 'erc20';
  return least > (isCurrency ? DUST_PRICE : 0n);
}

function seaportOrder(order: Struct, path: string): TypedDataOrder {
  const offerer = order.offerer as string;
  const consideration = (order.consideration as Struct[]).map((item, index) => ({
    ...orderItem(item, index),
    recipient: item.recipient as string,
  }));
  return {
    path,
    offerer,
    zone: order.zone as string,
    offer: (order.offer as Struct[]).map(orderItem),
    consideration,
    startTime: order.startTime as bigint,
    endTime: order.endTime as bigint,
    paysOfferer: consideration.some(
      (item) => item.recipient === offerer && isRealPayment(item)
    ),
  };
}

/** Every order below a bulk tree. Empty slots are padding with no offerer. */
function bulkOrders(node: Value, path: string): TypedDataOrder[] {
  if (Array.isArray(node)) {
    return node.flatMap((child, index) => bulkOrders(child, `${path}[${index}]`));
  }
  const order = node as Struct;
  if (isZeroAddress(order.offerer as string)) return [];
  return [seaportOrder(order, path)];
}

function isBulkOrder(typeString: string): boolean {
  const head = BULK_ORDER.exec(typeString);
  return (
    head !== null &&
    typeString.slice(head[0].length) === `${SEAPORT_ITEMS}${SEAPORT_ORDER}`
  );
}

/** The one extra field of a Permit2 witness type, or null for other types. */
function witnessField(primaryType: string, types: Types, typeString: string): Field | null {
  if (!WITNESS_PREFIXES.some((prefix) => typeString.startsWith(prefix))) return null;
  // Permit2 hashes TokenPermissions itself, so another definition never fits.
  if (!typeString.includes(`)${TOKEN_PERMISSIONS}`)) return null;
  const fields = types.get(primaryType)!;
  return fields.length === 5 ? fields[4]! : null;
}

/**
 * Decode the JSON that `eth_signTypedData_v4` takes. Returns null when the
 * input is not JSON at all, and throws when it is but cannot be signed as it
 * stands, for example because a field is missing.
 *
 * A message is recognized by its full EIP-712 type, not by its name: a
 * contract rejects a signature over any other type, so a `Permit` with
 * different fields is not an ERC-20 permit and stays `unknown`.
 */
export function decodeTypedData(input: string): TypedDataDecoded | null {
  if (!isTypedDataInput(input)) return null;
  let json: unknown;
  try {
    json = JSON.parse(input);
  } catch {
    throw new Error('input starts like JSON but is not valid JSON');
  }
  if (!isRecord(json)) throw new Error('typed data must be an object');
  const { primaryType, domain = {} } = json;
  const types = parseTypes(json.types);
  if (typeof primaryType !== 'string' || !types.has(primaryType)) {
    throw new Error('typed data: "primaryType" is not one of the types');
  }
  if (!isRecord(domain)) throw new Error('typed data: domain is not an object');

  const allTypes = new Map(types).set('EIP712Domain', domainFields(types, domain));
  const unsignedFields: string[] = [];
  const domainValues = readValue(
    'EIP712Domain',
    domain,
    'domain',
    allTypes,
    unsignedFields
  ) as Struct;
  const message = readValue(
    primaryType,
    json.message,
    'message',
    allTypes,
    unsignedFields
  ) as Struct;

  const typeString = encodeType(primaryType, allTypes);
  const decoded: TypedDataDecoded = {
    method: 'typed_data',
    kind: KINDS.get(typeString) ?? 'unknown',
    primaryType,
    typeString,
    domain: readDomain(domainValues),
    digest: hashTypedData({
      types: Object.fromEntries(allTypes),
      primaryType,
      domain: domainValues,
      message,
    } as Parameters<typeof hashTypedData>[0]) as Hex,
    owner: null,
    grants: [],
    orders: [],
    payment: null,
    safeTx: null,
    witnessType: null,
    unsignedFields,
  };

  const witness = witnessField(primaryType, allTypes, typeString);
  if (witness) {
    decoded.kind = 'permit2_transfer';
    decoded.witnessType = witness.type;
  }
  if (decoded.kind === 'erc20_permit') {
    decoded.owner = (message.owner ?? message.holder) as string;
    decoded.grants = [erc20Permit(message, decoded.domain.verifyingContract)];
  } else if (decoded.kind === 'permit2_allowance' || decoded.kind === 'permit2_transfer') {
    decoded.grants = permit2Grants(message, decoded.kind);
  } else if (decoded.kind === 'nft_permit') {
    decoded.grants = [nftPermit(message, decoded.domain.verifyingContract)];
  } else if (decoded.kind === 'erc3009_transfer') {
    const token = decoded.domain.verifyingContract;
    decoded.payment = signedPayment(message, token, primaryType);
    decoded.owner = decoded.payment.from;
  } else if (decoded.kind === 'erc3009_cancel') {
    decoded.owner = message.authorizer as string;
  } else if (decoded.kind === 'safe_tx') {
    decoded.safeTx = signedSafeTx(message);
    decoded.owner = decoded.domain.verifyingContract;
  } else if (decoded.kind === 'seaport_order') {
    decoded.orders = [seaportOrder(message, '')];
  } else if (isBulkOrder(typeString)) {
    decoded.kind = 'seaport_order';
    decoded.orders = bulkOrders(message.tree!, 'tree');
  }
  return decoded;
}

/** Risks that come from the message itself, without any address list. */
export function typedDataRisks(decoded: TypedDataDecoded): string[] {
  const risks: string[] = [];
  if (decoded.orders.some((order) => order.offer.length > 0 && !order.paysOfferer)) {
    risks.push(SEAPORT_UNPAID_ORDER_RISK);
  }
  // Some bridged tokens put the chain id in the salt instead.
  if (decoded.domain.chainId === null && decoded.domain.salt === null) {
    risks.push(TYPED_DATA_ANY_CHAIN_RISK);
  }
  if (decoded.unsignedFields.length > 0) risks.push(TYPED_DATA_UNSIGNED_FIELDS_RISK);
  return risks;
}
