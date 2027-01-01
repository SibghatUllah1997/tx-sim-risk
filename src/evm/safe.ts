import {
  decodeFunctionData,
  parseAbi,
  toFunctionSelector,
  type AbiFunction,
  type Hex,
} from 'viem';
import { isHexString, stripHexPrefix } from './hex';

/**
 * Packed ECDSA signatures in a Safe `execTransaction` are 65 bytes each.
 * Shorter blobs cannot satisfy the threshold on their own.
 */
export const SAFE_PACKED_SIGNATURE_BYTES = 65;

/** Risk id when the Safe uses DelegateCall, which can overwrite its storage. */
export const SAFE_DELEGATECALL_RISK = 'safe_delegatecall';

/** Risk id when an approval or operator grant is tucked inside a Safe tx. */
export const SAFE_HIDDEN_GRANT_RISK = 'safe_hidden_grant';

/** Risk id when owner-submitted execTransaction carries no packed signatures. */
export const SAFE_MISSING_SIGNATURES_RISK = 'safe_missing_signatures';

/**
 * Safe's own MultiSend contracts: 1.1.1, then MultiSend and MultiSendCallOnly
 * of 1.3.0 (both deployments) and 1.4.1. A Safe reaches them with DelegateCall
 * for every batch, so that one DelegateCall is not a warning sign.
 */
export const MULTI_SEND_CONTRACTS: ReadonlySet<string> = new Set([
  '0x8d29be29923b68abfdd21e541b9374737b49cdad',
  '0xa238cbeb142c10ef7ad8442c6d1f9e89e07e7761',
  '0x998739bfdaadde7c933b942a68053933098f9eda',
  '0x40a2accbd92bca938b02010e17a5b8929b49130d',
  '0xa1dabef33b3b82c7814b6d82a79e50f4ac44102b',
  '0x38869bf66a61cf6bdb996a6ae40d5853fd43b526',
  '0x9641d764fc13c8b624c04430c7356c1c7c8102e2',
]);

const MULTI_SEND_SELECTOR = toFunctionSelector('multiSend(bytes)');

/**
 * True when a DelegateCall goes to one of those contracts and runs its batch
 * function. A copy at any other address can do what it likes with the Safe.
 */
export function isTrustedMultiSend(to: string, data: string): boolean {
  return (
    MULTI_SEND_CONTRACTS.has(to.toLowerCase()) &&
    data.toLowerCase().startsWith(MULTI_SEND_SELECTOR)
  );
}

/** Risk id when the Safe pays for gas at a price the transaction sets. */
export const SAFE_GAS_REFUND_RISK = 'safe_gas_refund';

/**
 * Which Safe execution ABI the calldata used. `safe_tx` is not calldata: it is
 * the EIP-712 message owners sign before anyone can call `execTransaction`.
 */
export type SafeVariant =
  | 'exec_transaction'
  | 'module'
  | 'module_return_data'
  | 'safe_tx';

/** Safe `Enum.Operation`: 0 = Call, 1 = DelegateCall. */
export type SafeOperation = 'call' | 'delegatecall';

export type SafeDecoded = {
  method: 'safe_exec';
  variant: SafeVariant;
  signature: string;
  to: string;
  value: bigint;
  /** Inner calldata, 0x-prefixed lowercase hex. Empty `0x` is a value transfer. */
  data: string;
  operation: SafeOperation;
  /** Gas limit forwarded to the inner call. Null on module variants. */
  safeTxGas: bigint | null;
  baseGas: bigint | null;
  gasPrice: bigint | null;
  gasToken: string | null;
  refundReceiver: string | null;
  /** Packed signature bytes. Null on module variants and for `safe_tx`. */
  signatures: string | null;
};

type CalldataVariant = Exclude<SafeVariant, 'safe_tx'>;

const ABI_TEXT: Readonly<Record<CalldataVariant, string>> = Object.freeze({
  exec_transaction:
    'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
  module:
    'function execTransactionFromModule(address to, uint256 value, bytes data, uint8 operation)',
  module_return_data:
    'function execTransactionFromModuleReturnData(address to, uint256 value, bytes data, uint8 operation)',
});

/** Canonical ABI signatures, keyed by variant. */
export const SAFE_SIGNATURES: Readonly<Record<CalldataVariant, string>> =
  Object.freeze({
    exec_transaction:
      'execTransaction(address,uint256,bytes,uint8,uint256,uint256,uint256,address,address,bytes)',
    module: 'execTransactionFromModule(address,uint256,bytes,uint8)',
    module_return_data:
      'execTransactionFromModuleReturnData(address,uint256,bytes,uint8)',
  });

type CatalogEntry = {
  variant: CalldataVariant;
  item: AbiFunction;
  selector: string;
};

function buildCatalog(): Map<string, CatalogEntry> {
  const bySelector = new Map<string, CatalogEntry>();
  for (const variant of Object.keys(ABI_TEXT) as CalldataVariant[]) {
    const item = parseAbi([ABI_TEXT[variant]])[0] as AbiFunction;
    bySelector.set(toFunctionSelector(item), {
      variant,
      item,
      selector: toFunctionSelector(item),
    });
  }
  return bySelector;
}

const CATALOG = buildCatalog();
const CATALOG_ABI: readonly AbiFunction[] = [...CATALOG.values()].map(
  (entry) => entry.item
);

function asHex(value: string): string {
  const hex = stripHexPrefix(value).toLowerCase();
  return hex.length === 0 ? '0x' : `0x${hex}`;
}

function asAddress(value: string): string {
  return `0x${stripHexPrefix(value).toLowerCase()}`;
}

function parseOperation(value: unknown, signature: string): SafeOperation {
  const n = typeof value === 'bigint' ? Number(value) : Number(value);
  if (n === 0) return 'call';
  if (n === 1) return 'delegatecall';
  throw new Error(`Malformed arguments for ${signature}`);
}

/**
 * How many packed 65-byte signatures `signatures` can hold. Module
 * variants have no signature field, so this returns null.
 */
export function packedSignatureCount(
  signatures: string | null | undefined
): number | null {
  if (signatures == null) return null;
  return Math.floor(stripHexPrefix(signatures).length / 2 / SAFE_PACKED_SIGNATURE_BYTES);
}

/** True when `execTransaction` carries at least one packed signature. */
export function hasPackedSignatures(decoded: SafeDecoded): boolean {
  const count = packedSignatureCount(decoded.signatures);
  return count != null && count > 0;
}

/** Risks for a DelegateCall, unless it is how the Safe runs a batch. */
export function safeDelegatecallRisks(
  call: Pick<SafeDecoded, 'operation' | 'to' | 'data'>
): string[] {
  return call.operation === 'delegatecall' && !isTrustedMultiSend(call.to, call.data)
    ? [SAFE_DELEGATECALL_RISK]
    : [];
}

/**
 * Risks when the transaction sets a gas price. The Safe then pays
 * `(gas used + baseGas) * gasPrice` to the refund receiver, and both numbers
 * are free to choose, so a refund can move as much as a transfer.
 */
export function safeGasRefundRisks(decoded: SafeDecoded): string[] {
  return decoded.gasPrice ? [SAFE_GAS_REFUND_RISK] : [];
}

/**
 * Risks when owner-submitted `execTransaction` has no packed signatures.
 * Module paths do not use this field, so they are not flagged.
 */
export function safeMissingSignatureRisks(decoded: SafeDecoded): string[] {
  if (decoded.variant !== 'exec_transaction') return [];
  return hasPackedSignatures(decoded) ? [] : [SAFE_MISSING_SIGNATURES_RISK];
}

/**
 * Decode Gnosis Safe `execTransaction` / `execTransactionFromModule`
 * calldata, or null when the selector is not a known Safe execution ABI.
 * Throws when the selector matches but the arguments are malformed, or
 * when `operation` is not Call (0) or DelegateCall (1).
 */
export function decodeSafeExec(data: string): SafeDecoded | null {
  if (!isHexString(data)) {
    throw new Error('Invalid hex data');
  }
  const hex = stripHexPrefix(data).toLowerCase();
  if (hex.length < 8) return null;
  const selector = `0x${hex.slice(0, 8)}`;
  const entry = CATALOG.get(selector);
  if (!entry) return null;

  const signature = SAFE_SIGNATURES[entry.variant];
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

  const to = asAddress(args[0] as string);
  const value = args[1] as bigint;
  const inner = asHex(args[2] as string);
  const operation = parseOperation(args[3], signature);

  if (entry.variant === 'exec_transaction') {
    return {
      method: 'safe_exec',
      variant: entry.variant,
      signature,
      to,
      value,
      data: inner,
      operation,
      safeTxGas: args[4] as bigint,
      baseGas: args[5] as bigint,
      gasPrice: args[6] as bigint,
      gasToken: asAddress(args[7] as string),
      refundReceiver: asAddress(args[8] as string),
      signatures: asHex(args[9] as string),
    };
  }

  return {
    method: 'safe_exec',
    variant: entry.variant,
    signature,
    to,
    value,
    data: inner,
    operation,
    safeTxGas: null,
    baseGas: null,
    gasPrice: null,
    gasToken: null,
    refundReceiver: null,
    signatures: null,
  };
}
