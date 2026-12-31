import {
  lookupAddressLabel,
  type CatalogEntry,
} from './catalog';
import {
  isEffectivelyUnlimited,
  matchSelectorWords,
  parseAddressFromWord,
  parseUint256FromWord,
} from './hex';

export type Erc20ApproveDecoded = {
  method: 'erc20_approve';
  spender: string;
  amount: bigint;
  /** At or near the maximum (see `isEffectivelyUnlimited`). */
  isUnlimitedApproval: boolean;
};

export type Erc721ApproveDecoded = {
  method: 'erc721_approve';
  operator: string;
  tokenId: bigint;
  /** Why this call was read as ERC-721 rather than ERC-20. */
  classifiedBy: 'nft_catalog' | 'token_id';
};

export type ApproveDecoded = Erc20ApproveDecoded | Erc721ApproveDecoded;

export type ApproveClassification = {
  kind: 'erc20' | 'erc721';
  reason: 'nft_catalog' | 'token_id' | 'default';
};

/** Inputs that can tell ERC-20 `approve` from ERC-721 `approve`. */
export type ApproveClassifyOptions = {
  /** Call target (the token or NFT contract). */
  to?: string | null;
  /** Override the built-in address catalog. */
  catalog?: ReadonlyMap<string, CatalogEntry>;
};

const APPROVE_SELECTOR = '095ea7b3'; // keccak256('approve(address,uint256)')[0..4]
const APPROVE_SIGNATURE = 'approve(address,uint256)';

/**
 * Art Blocks and similar contracts pack `project * 1_000_000 + edition`.
 * A non-zero edition keeps round 6-decimal ERC-20 amounts (1 USDC = 1e6)
 * from being treated as token ids.
 */
const PACKED_TOKEN_ID_STRIDE = 1_000_000n;
const PACKED_TOKEN_ID_MAX_PROJECT = 500n;
const PACKED_TOKEN_ID_MAX_EDITION = 10_000n;

function parseApproveWords(
  data: string
): { spender: string; amount: bigint } | null {
  const words = matchSelectorWords(data, APPROVE_SELECTOR, 2, APPROVE_SIGNATURE);
  if (!words) return null;
  return {
    spender: parseAddressFromWord(words[0]!),
    amount: parseUint256FromWord(words[1]!),
  };
}

/**
 * True when `value` is a packed collection token id (Art Blocks-style
 * `project * 1e6 + edition`) rather than a typical ERC-20 amount.
 * Sequential ids 1–10000 stay ERC-20 unless the target is a known NFT:
 * those also match dust approvals and the existing test corpus.
 */
export function looksLikeErc721TokenId(value: bigint): boolean {
  if (value <= 0n || isEffectivelyUnlimited(value)) return false;
  if (value < PACKED_TOKEN_ID_STRIDE) return false;
  const project = value / PACKED_TOKEN_ID_STRIDE;
  const edition = value % PACKED_TOKEN_ID_STRIDE;
  return (
    project >= 1n &&
    project <= PACKED_TOKEN_ID_MAX_PROJECT &&
    edition >= 1n &&
    edition <= PACKED_TOKEN_ID_MAX_EDITION
  );
}

/**
 * Choose ERC-20 vs ERC-721 for the shared `approve(address,uint256)`
 * selector. A known NFT target always wins, including hash token ids
 * (ENS names) that would otherwise look like an unlimited allowance.
 * A known ERC-20 token always stays ERC-20. Packed token ids can still
 * give it away when the target is missing or unlabelled.
 */
export function classifyApprove(
  amount: bigint,
  options?: ApproveClassifyOptions
): ApproveClassification {
  const label = options?.to
    ? lookupAddressLabel(options.to, options.catalog)
    : null;
  if (label?.kind === 'nft') {
    return { kind: 'erc721', reason: 'nft_catalog' };
  }
  if (label?.kind === 'token') {
    return { kind: 'erc20', reason: 'default' };
  }
  if (looksLikeErc721TokenId(amount)) {
    return { kind: 'erc721', reason: 'token_id' };
  }
  return { kind: 'erc20', reason: 'default' };
}

/**
 * Decode ERC-20 `approve(address,uint256)`. Always uses the ERC-20
 * reading: the second argument is an amount. Use {@link decodeApprove}
 * when the call target or token id might mean ERC-721.
 */
export function decodeErc20Approve(data: string): Erc20ApproveDecoded | null {
  const parsed = parseApproveWords(data);
  if (!parsed) return null;
  return {
    method: 'erc20_approve',
    spender: parsed.spender,
    amount: parsed.amount,
    isUnlimitedApproval: isEffectivelyUnlimited(parsed.amount),
  };
}

/**
 * Decode `approve(address,uint256)` as ERC-20 or ERC-721 when the target
 * or the second argument gives the standard away. Same selector, same
 * words; different meaning.
 */
export function decodeApprove(
  data: string,
  options?: ApproveClassifyOptions
): ApproveDecoded | null {
  const parsed = parseApproveWords(data);
  if (!parsed) return null;
  const classified = classifyApprove(parsed.amount, options);
  if (classified.kind === 'erc721') {
    return {
      method: 'erc721_approve',
      operator: parsed.spender,
      tokenId: parsed.amount,
      classifiedBy:
        classified.reason === 'token_id' ? 'token_id' : 'nft_catalog',
    };
  }
  return {
    method: 'erc20_approve',
    spender: parsed.spender,
    amount: parsed.amount,
    isUnlimitedApproval: isEffectivelyUnlimited(parsed.amount),
  };
}

export function isUnlimitedErc20Approval(data: string): boolean {
  const decoded = decodeErc20Approve(data);
  return decoded?.isUnlimitedApproval ?? false;
}
