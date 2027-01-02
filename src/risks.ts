import { BLOCKLISTED_SPENDER_RISK } from './config';
import { APPROVAL_TO_EOA_RISK } from './evm/addressKind';
import { ERC1155_APPROVE_ALL_RISK } from './evm/erc1155';
import { ERC721_APPROVE_ALL_RISK } from './evm/erc721';
import { UNLIMITED_PERMIT_RISK } from './evm/permit';
import {
  MULTICALL_BATCHED_GRANT_RISK,
  MULTICALL_DEPTH_LIMIT_RISK,
} from './evm/multicall';
import { PERMIT2_NO_EXPIRY_RISK } from './evm/permit2';
import {
  ERC4337_CALLDATA_APPROVAL_RISK,
  ERC4337_PAYMASTER_RISK,
} from './evm/userOp';
import {
  SAFE_DELEGATECALL_RISK,
  SAFE_HIDDEN_GRANT_RISK,
  SAFE_GAS_REFUND_RISK,
  SAFE_MISSING_SIGNATURES_RISK,
} from './evm/safe';
import {
  SAFE_FALLBACK_HANDLER_RISK,
  SAFE_GUARD_CHANGED_RISK,
  SAFE_MODULE_ENABLED_RISK,
  SAFE_SIGNERS_CHANGED_RISK,
  SAFE_SINGLE_SIGNATURE_RISK,
} from './evm/safeChange';
import { UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK } from './evm/universalRouter';
import { COWSWAP_HIDDEN_GRANT_RISK } from './evm/cowswap';
import { ONEINCH_HIDDEN_GRANT_RISK } from './evm/oneInch';
import { ZEROEX_HIDDEN_GRANT_RISK } from './evm/zeroEx';
import { SEAPORT_HIDDEN_GRANT_RISK } from './evm/seaport';
import { LOOKSRARE_HIDDEN_GRANT_RISK } from './evm/looksrare';
import { BLUR_HIDDEN_GRANT_RISK } from './evm/blur';
import { SUDOSWAP_ZERO_MIN_OUTPUT_RISK } from './evm/sudoswap';
import { UNISWAP_V2_ZERO_MIN_OUTPUT_RISK } from './evm/uniswapV2';
import { UNISWAP_V3_ZERO_MIN_OUTPUT_RISK } from './evm/uniswapV3';
import {
  EIP7702_BROAD_DELEGATE_RISK,
  EIP7702_DELEGATION_RISK,
} from './evm/eip7702';
import { NATIVE_VALUE_NONPAYABLE_CALL_RISK } from './evm/nativeValue';
import { LIVE_CALL_REVERTED_RISK } from './evm/liveCall';
import {
  SEAPORT_UNPAID_ORDER_RISK,
  TYPED_DATA_ANY_CHAIN_RISK,
  TYPED_DATA_UNSIGNED_FIELDS_RISK,
  UNCHECKED_SIGNATURE_RISK,
} from './evm/typedData';
import { PHISHING_SPENDER_RISK } from './evm/phishing';
import { SOLANA_ATA_MISMATCH_RISK } from './solana/ata';
import { SOLANA_SUSPICIOUS_CPI_RISK } from './solana/cpi';
import { SOLANA_ACCOUNT_ASSIGN_RISK, SOLANA_DURABLE_NONCE_RISK } from './solana/system';
import {
  SOLANA_AUTHORITY_CHANGE_RISK,
  SOLANA_CLOSE_TO_OTHER_RISK,
  SOLANA_TOKEN_DELEGATE_RISK,
} from './solana/splToken';

/** Risk id emitted when an ERC-20 allowance is at or near the maximum. */
export const UNLIMITED_APPROVAL_RISK = 'unlimited_approval';

/** Risk id emitted when an ERC-20 transfer sends tokens to the zero address. */
export const BURN_TO_ZERO_ADDRESS_RISK = 'burn_to_zero_address';

/** Risk id emitted when the transaction makes a call that no decoder claims. */
export const UNCHECKED_CALL_RISK = 'unchecked_call';

export const KNOWN_RISK_IDS = [
  UNLIMITED_APPROVAL_RISK,
  BURN_TO_ZERO_ADDRESS_RISK,
  ERC721_APPROVE_ALL_RISK,
  ERC1155_APPROVE_ALL_RISK,
  PHISHING_SPENDER_RISK,
  APPROVAL_TO_EOA_RISK,
  BLOCKLISTED_SPENDER_RISK,
  SOLANA_ATA_MISMATCH_RISK,
  SOLANA_SUSPICIOUS_CPI_RISK,
  SOLANA_AUTHORITY_CHANGE_RISK,
  SOLANA_TOKEN_DELEGATE_RISK,
  SOLANA_CLOSE_TO_OTHER_RISK,
  SOLANA_ACCOUNT_ASSIGN_RISK,
  SOLANA_DURABLE_NONCE_RISK,
  UNLIMITED_PERMIT_RISK,
  PERMIT2_NO_EXPIRY_RISK,
  MULTICALL_BATCHED_GRANT_RISK,
  MULTICALL_DEPTH_LIMIT_RISK,
  ERC4337_PAYMASTER_RISK,
  ERC4337_CALLDATA_APPROVAL_RISK,
  SAFE_DELEGATECALL_RISK,
  SAFE_HIDDEN_GRANT_RISK,
  SAFE_MISSING_SIGNATURES_RISK,
  SAFE_GAS_REFUND_RISK,
  SAFE_SIGNERS_CHANGED_RISK,
  SAFE_SINGLE_SIGNATURE_RISK,
  SAFE_MODULE_ENABLED_RISK,
  SAFE_GUARD_CHANGED_RISK,
  SAFE_FALLBACK_HANDLER_RISK,
  UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK,
  COWSWAP_HIDDEN_GRANT_RISK,
  ONEINCH_HIDDEN_GRANT_RISK,
  ZEROEX_HIDDEN_GRANT_RISK,
  SEAPORT_HIDDEN_GRANT_RISK,
  LOOKSRARE_HIDDEN_GRANT_RISK,
  BLUR_HIDDEN_GRANT_RISK,
  SUDOSWAP_ZERO_MIN_OUTPUT_RISK,
  UNISWAP_V2_ZERO_MIN_OUTPUT_RISK,
  UNISWAP_V3_ZERO_MIN_OUTPUT_RISK,
  EIP7702_DELEGATION_RISK,
  EIP7702_BROAD_DELEGATE_RISK,
  NATIVE_VALUE_NONPAYABLE_CALL_RISK,
  LIVE_CALL_REVERTED_RISK,
  UNCHECKED_CALL_RISK,
  SEAPORT_UNPAID_ORDER_RISK,
  TYPED_DATA_ANY_CHAIN_RISK,
  TYPED_DATA_UNSIGNED_FIELDS_RISK,
  UNCHECKED_SIGNATURE_RISK,
] as const;

export type KnownRiskId = (typeof KNOWN_RISK_IDS)[number];

/**
 * Output severity for a finding. `info` is reserved for reports with no
 * risks (and for future informational notes). `warn` is a heuristic or
 * easily reversible action. `high` is a grant or transfer that can drain
 * assets or targets an explicitly untrusted party.
 */
export type RiskSeverity = 'info' | 'warn' | 'high';

export type RiskDetail = {
  id: string;
  reason: string;
  severity: RiskSeverity;
};

export const RISK_SEVERITY_RANK: Readonly<Record<RiskSeverity, number>> =
  Object.freeze({
    info: 0,
    warn: 1,
    high: 2,
  });

/**
 * Stable severity for each known risk id. Amount-based and threat-intel
 * hits are `high`; heuristic EOA grants and burns (often intentional)
 * are `warn`.
 */
export const RISK_SEVERITIES: Readonly<Record<KnownRiskId, RiskSeverity>> =
  Object.freeze({
    [UNLIMITED_APPROVAL_RISK]: 'high',
    [BURN_TO_ZERO_ADDRESS_RISK]: 'warn',
    [ERC721_APPROVE_ALL_RISK]: 'high',
    [ERC1155_APPROVE_ALL_RISK]: 'high',
    [PHISHING_SPENDER_RISK]: 'high',
    [APPROVAL_TO_EOA_RISK]: 'warn',
    [BLOCKLISTED_SPENDER_RISK]: 'high',
    [SOLANA_ATA_MISMATCH_RISK]: 'warn',
    [SOLANA_SUSPICIOUS_CPI_RISK]: 'high',
    [SOLANA_AUTHORITY_CHANGE_RISK]: 'high',
    [SOLANA_TOKEN_DELEGATE_RISK]: 'warn',
    [SOLANA_CLOSE_TO_OTHER_RISK]: 'warn',
    [SOLANA_ACCOUNT_ASSIGN_RISK]: 'high',
    [SOLANA_DURABLE_NONCE_RISK]: 'warn',
    [UNLIMITED_PERMIT_RISK]: 'high',
    [PERMIT2_NO_EXPIRY_RISK]: 'warn',
    [MULTICALL_BATCHED_GRANT_RISK]: 'warn',
    [MULTICALL_DEPTH_LIMIT_RISK]: 'warn',
    [ERC4337_PAYMASTER_RISK]: 'warn',
    [ERC4337_CALLDATA_APPROVAL_RISK]: 'high',
    [SAFE_DELEGATECALL_RISK]: 'high',
    [SAFE_HIDDEN_GRANT_RISK]: 'warn',
    [SAFE_MISSING_SIGNATURES_RISK]: 'warn',
    [SAFE_GAS_REFUND_RISK]: 'warn',
    [SAFE_SIGNERS_CHANGED_RISK]: 'warn',
    [SAFE_SINGLE_SIGNATURE_RISK]: 'high',
    [SAFE_MODULE_ENABLED_RISK]: 'high',
    [SAFE_GUARD_CHANGED_RISK]: 'warn',
    [SAFE_FALLBACK_HANDLER_RISK]: 'high',
    [UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK]: 'warn',
    [COWSWAP_HIDDEN_GRANT_RISK]: 'warn',
    [ONEINCH_HIDDEN_GRANT_RISK]: 'warn',
    [ZEROEX_HIDDEN_GRANT_RISK]: 'warn',
    [SEAPORT_HIDDEN_GRANT_RISK]: 'warn',
    [LOOKSRARE_HIDDEN_GRANT_RISK]: 'warn',
    [BLUR_HIDDEN_GRANT_RISK]: 'warn',
    [SUDOSWAP_ZERO_MIN_OUTPUT_RISK]: 'warn',
    [UNISWAP_V2_ZERO_MIN_OUTPUT_RISK]: 'warn',
    [UNISWAP_V3_ZERO_MIN_OUTPUT_RISK]: 'warn',
    [EIP7702_DELEGATION_RISK]: 'high',
    [EIP7702_BROAD_DELEGATE_RISK]: 'high',
    [NATIVE_VALUE_NONPAYABLE_CALL_RISK]: 'warn',
    [LIVE_CALL_REVERTED_RISK]: 'warn',
    [UNCHECKED_CALL_RISK]: 'warn',
    [SEAPORT_UNPAID_ORDER_RISK]: 'high',
    [TYPED_DATA_ANY_CHAIN_RISK]: 'warn',
    [TYPED_DATA_UNSIGNED_FIELDS_RISK]: 'warn',
    [UNCHECKED_SIGNATURE_RISK]: 'warn',
  });

/**
 * Severity for a risk id. Unknown ids default to `warn` so a newer
 * producer cannot be silently treated as informational.
 */
export function severityForRisk(id: string): RiskSeverity {
  if (isKnownRiskId(id)) return RISK_SEVERITIES[id];
  return 'warn';
}

/**
 * Highest severity among `ids`. An empty list is `info` so a clean
 * report still has a defined roll-up.
 */
export function highestSeverity(ids: readonly string[]): RiskSeverity {
  let max: RiskSeverity = 'info';
  for (const id of ids) {
    const next = severityForRisk(id);
    if (RISK_SEVERITY_RANK[next] > RISK_SEVERITY_RANK[max]) max = next;
  }
  return max;
}

/** Parse `info`, `warn` or `high` (any case). Throws on anything else. */
export function parseSeverity(value: string): RiskSeverity {
  const text = value.trim().toLowerCase();
  if (text === 'info' || text === 'warn' || text === 'high') return text;
  throw new Error(`Unknown severity "${value}"; use info, warn, or high`);
}

/** True when `actual` is the same as or more serious than `threshold`. */
export function severityAtLeast(
  actual: RiskSeverity,
  threshold: RiskSeverity
): boolean {
  return RISK_SEVERITY_RANK[actual] >= RISK_SEVERITY_RANK[threshold];
}

/**
 * Plain-English explanation for each risk id the decoder currently emits.
 * Keep these stable: reports and CLI text quote them directly.
 */
export const RISK_REASONS: Readonly<Record<KnownRiskId, string>> = Object.freeze({
  [UNLIMITED_APPROVAL_RISK]:
    "The spender is approved for more than any holder could own, so it can move the holder's entire token balance until the allowance is revoked.",
  [BURN_TO_ZERO_ADDRESS_RISK]:
    'Tokens are sent to the zero address, which permanently removes them from circulation.',
  [ERC721_APPROVE_ALL_RISK]:
    'The operator is approved for every ERC-721 token the holder owns in this collection, not just a single token id.',
  [ERC1155_APPROVE_ALL_RISK]:
    'The operator is approved for every ERC-1155 token id the holder owns in this collection.',
  [PHISHING_SPENDER_RISK]:
    'The transaction calls, pays, or gives access to an address on the list of known phishing addresses.',
  [APPROVAL_TO_EOA_RISK]:
    'The spender or operator is an externally owned account rather than a contract, which is a common pattern in approval-phishing scams.',
  [BLOCKLISTED_SPENDER_RISK]:
    'The transaction calls, pays, or gives access to an address on your configured block list.',
  [SOLANA_ATA_MISMATCH_RISK]:
    'An associated token account instruction names an account that is not the address derived from its wallet, mint, and token program.',
  [SOLANA_SUSPICIOUS_CPI_RISK]:
    'The transaction invokes, or can cross-program-invoke into, a program on the built-in list of known-bad Solana program ids.',
  [SOLANA_AUTHORITY_CHANGE_RISK]:
    'An SPL Token SetAuthority instruction reassigns or clears mint, freeze, owner, or close authority, which can lock or steal the token account.',
  [SOLANA_TOKEN_DELEGATE_RISK]:
    'An SPL Token approve lets another account move tokens out of this one until it is revoked. Most Solana apps do not need that, because the transaction itself can carry the transfer.',
  [SOLANA_CLOSE_TO_OTHER_RISK]:
    'Closes a token account and pays what is left in it to someone other than its owner. That is the rent deposit, and for wrapped SOL it is the whole balance.',
  [SOLANA_ACCOUNT_ASSIGN_RISK]:
    'Hands an account to another program. If it is a wallet, that program controls the SOL in it from then on and the wallet\'s own key no longer does.',
  [SOLANA_DURABLE_NONCE_RISK]:
    'Uses a durable nonce instead of a recent blockhash, so once signed it does not expire after a minute or two. Whoever holds it can send it at any time until the nonce is advanced.',
  [UNLIMITED_PERMIT_RISK]:
    "A signed permit grants the spender more than any holder could own, so anyone holding the signature can let it move the owner's entire token balance.",
  [PERMIT2_NO_EXPIRY_RISK]:
    'The Permit2 allowance or signature deadline never expires, or is set centuries away, so a granted spender can keep using it until it is revoked.',
  [MULTICALL_BATCHED_GRANT_RISK]:
    'An approval, permit, or operator grant is bundled inside a multicall batch, where wallets that only show the outer call can hide it.',
  [MULTICALL_DEPTH_LIMIT_RISK]:
    'The transaction nests calls deeper than the analyzer follows, so some inner calls were not checked.',
  [ERC4337_PAYMASTER_RISK]:
    'The UserOperation names a paymaster, so a third party sponsors gas and can apply its own policy to whether the operation is included.',
  [ERC4337_CALLDATA_APPROVAL_RISK]:
    'The UserOperation callData grants a token allowance or NFT operator, which can be easy to miss inside an account-abstraction envelope.',
  [SAFE_DELEGATECALL_RISK]:
    'The Safe transaction uses DelegateCall, so the target runs in the Safe\'s context and can overwrite owners, modules, or other storage.',
  [SAFE_HIDDEN_GRANT_RISK]:
    'An approval, permit, or operator grant is nested inside a Safe execTransaction, where wallets that only show the outer Safe call can hide it.',
  [SAFE_MISSING_SIGNATURES_RISK]:
    'The execTransaction carries no packed signatures, so it cannot meet the Safe threshold unless a hash was pre-approved on-chain.',
  [SAFE_GAS_REFUND_RISK]:
    'The Safe pays for gas at a price and base amount that the transaction sets, so the refund can move far more than the gas costs.',
  [SAFE_SIGNERS_CHANGED_RISK]:
    'Changes who can sign for the Safe or how many must sign. Check the new owner with the person it belongs to, and check that the threshold does not drop.',
  [SAFE_SINGLE_SIGNATURE_RISK]:
    'Leaves the Safe with a threshold of one, so any single owner key can move everything in it.',
  [SAFE_MODULE_ENABLED_RISK]:
    'Enables a module, a contract that can send any transaction from the Safe without an owner signing it.',
  [SAFE_GUARD_CHANGED_RISK]:
    'Sets or removes a guard. A new guard can refuse every later transaction, including the one that would remove it, and removing one drops the checks it made.',
  [SAFE_FALLBACK_HANDLER_RISK]:
    'Sets the contract that answers for the Safe when a token or exchange asks whether it signed something, so a hostile one can approve permits and orders in its name.',
  [UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK]:
    'A Permit2 allowance is nested inside a Uniswap Universal Router execute plan, where wallets that only show the outer swap can hide the grant.',
  [COWSWAP_HIDDEN_GRANT_RISK]:
    'An approval, permit, or operator grant is nested inside a CowSwap settle interaction, where wallets that only show the outer settlement can hide it.',
  [ONEINCH_HIDDEN_GRANT_RISK]:
    'An approval, permit, or operator grant is nested inside a 1inch Aggregation Router swap, where wallets that only show the outer swap can hide the grant.',
  [ZEROEX_HIDDEN_GRANT_RISK]:
    'An approval, permit, or operator grant is nested inside a 0x Exchange Proxy transform or meta-transaction, where wallets that only show the outer swap can hide the grant.',
  [SEAPORT_HIDDEN_GRANT_RISK]:
    'An approval, permit, or operator grant is nested inside Seaport extraData, where wallets that only show the outer marketplace fill can hide the grant.',
  [LOOKSRARE_HIDDEN_GRANT_RISK]:
    'An approval, permit, or operator grant is nested inside LooksRare additionalParameters, where wallets that only show the outer marketplace fill can hide the grant.',
  [BLUR_HIDDEN_GRANT_RISK]:
    'An approval, permit, or operator grant is nested inside Blur extraParams or extraSignature, where wallets that only show the outer marketplace fill can hide the grant.',
  [SUDOSWAP_ZERO_MIN_OUTPUT_RISK]:
    'The Sudoswap sale sets a minimum output of zero, so the router accepts whatever price the pair quotes when it runs, including a price near nothing.',
  [UNISWAP_V2_ZERO_MIN_OUTPUT_RISK]:
    'The Uniswap V2 swap sets amountOutMin to zero, so the router accepts whatever price the pair quotes when it runs, including a price near nothing.',
  [UNISWAP_V3_ZERO_MIN_OUTPUT_RISK]:
    'The Uniswap V3 swap sets amountOutMinimum to zero, so the router accepts whatever price the pool quotes when it runs, including a price near nothing.',
  [EIP7702_DELEGATION_RISK]:
    'The type-4 transaction designates a contract whose code will run in place of the sender EOA for later calls, until the designation is cleared.',
  [EIP7702_BROAD_DELEGATE_RISK]:
    'An authorization uses chain id 0, so the delegate designation is valid on every chain rather than the chain this transaction is sent on.',
  [NATIVE_VALUE_NONPAYABLE_CALL_RISK]:
    'The transaction sends native ETH with a call that the token or wallet standard defines as non-payable, so a genuine contract would revert and the value is either a mistake or the target is not what it claims.',
  [LIVE_CALL_REVERTED_RISK]:
    'A live eth_call of this transaction against the configured RPC reverted, so sending it as-is would fail and still cost gas.',
  [UNCHECKED_CALL_RISK]:
    'The transaction makes at least one call that no decoder recognizes, so nothing here says whether that call is safe.',
  [SEAPORT_UNPAID_ORDER_RISK]:
    'The signed Seaport order gives items away and guarantees the offerer nothing worth having in return. Anyone with the signature can take them.',
  [TYPED_DATA_ANY_CHAIN_RISK]:
    'The signed domain names no chain, so the same signature works on every chain where the contract has the same address.',
  [TYPED_DATA_UNSIGNED_FIELDS_RISK]:
    'The message shows fields that its type does not list. They are not part of what is signed, so they can say anything.',
  [UNCHECKED_SIGNATURE_RISK]:
    'The message has a type that no rule knows, or carries a part that none does, so nothing here says what signing it allows.',
});

export function isKnownRiskId(id: string): id is KnownRiskId {
  return (KNOWN_RISK_IDS as readonly string[]).includes(id);
}

/**
 * Human-readable reason for a risk id. Unknown ids get a fallback string
 * instead of throwing, so a newer report consumer can still print something.
 */
export function reasonForRisk(id: string): string {
  if (isKnownRiskId(id)) return RISK_REASONS[id];
  return `No reason is recorded for risk id ${id}.`;
}

/** Pair each risk id with its reason and severity, preserving input order. */
export function describeRisks(ids: readonly string[]): RiskDetail[] {
  return ids.map((id) => ({
    id,
    reason: reasonForRisk(id),
    severity: severityForRisk(id),
  }));
}

/**
 * Every known risk with its severity and reason, most severe first and then
 * by id, so a team can see what `--ignore` and `--ignore-file` accept.
 */
export function listKnownRisks(): RiskDetail[] {
  return describeRisks(KNOWN_RISK_IDS).sort(
    (a, b) =>
      RISK_SEVERITY_RANK[b.severity] - RISK_SEVERITY_RANK[a.severity] ||
      a.id.localeCompare(b.id)
  );
}

/**
 * Look up one risk id, as given to `--explain`. Surrounding spaces and upper
 * case are accepted, since ids are often copied from a report. An id the
 * decoder does not emit is an error that lists the known ones.
 */
export function explainRisk(id: string): RiskDetail {
  const key = id.trim().toLowerCase();
  if (key === '') {
    throw new Error('--explain needs a risk id');
  }
  if (!isKnownRiskId(key)) {
    throw new Error(`Unknown risk id "${id.trim()}"; known ids: ${KNOWN_RISK_IDS.join(', ')}`);
  }
  return { id: key, reason: RISK_REASONS[key], severity: RISK_SEVERITIES[key] };
}
