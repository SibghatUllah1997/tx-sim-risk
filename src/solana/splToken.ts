import { PublicKey } from '@solana/web3.js';
import { AuthorityType } from '@solana/spl-token';
import { stripHexPrefix } from '../evm/hex';
import { SPL_TOKEN_2022_PROGRAM_ID, SPL_TOKEN_PROGRAM_ID } from './ata';
import type { SolanaInstructionSkeleton, SolanaTxSkeleton } from './skeleton';

/** Risk id when a token account or mint authority is reassigned or cleared. */
export const SOLANA_AUTHORITY_CHANGE_RISK = 'solana_authority_change';
/** Risk id when an approve lets another account move a limited amount. */
export const SOLANA_TOKEN_DELEGATE_RISK = 'solana_token_delegate';
/** Risk id when a closed token account pays out to someone else. */
export const SOLANA_CLOSE_TO_OTHER_RISK = 'solana_close_to_other';

/**
 * Amounts and supplies are a u64. An approval of half of it or more is a
 * request for everything the account will ever hold.
 */
export const UNLIMITED_SPL_AMOUNT = 1n << 63n;

export type SplTokenKind =
  | 'transfer'
  | 'transfer_checked'
  | 'approve'
  | 'approve_checked'
  | 'revoke'
  | 'set_authority'
  | 'mint_to'
  | 'mint_to_checked'
  | 'burn'
  | 'burn_checked'
  | 'close_account'
  | 'freeze_account'
  | 'thaw_account';

export type SplAuthorityTypeName =
  | 'mint_tokens'
  | 'freeze_account'
  | 'account_owner'
  | 'close_account'
  | 'other';

/**
 * One decoded SPL Token / Token-2022 instruction. Fields that do not apply
 * to the kind are null (a Transfer has no mint; a SetAuthority has no amount).
 */
export type SolanaSplInstruction = {
  instructionIndex: number;
  kind: SplTokenKind;
  programId: string;
  isToken2022: boolean;
  source: string | null;
  destination: string | null;
  /** The account that may move tokens after an approve. */
  delegate: string | null;
  mint: string | null;
  owner: string | null;
  amount: string | null;
  decimals: number | null;
  account: string | null;
  currentAuthority: string | null;
  newAuthority: string | null;
  authorityType: SplAuthorityTypeName | null;
  isAuthorityRevoked: boolean;
};

type AccountSlot =
  | 'source'
  | 'destination'
  | 'delegate'
  | 'mint'
  | 'owner'
  | 'account'
  | 'currentAuthority';

/**
 * Tags that only set up a mint or account, update a wrapped SOL balance, or
 * return a value. None of them touches tokens someone already holds.
 */
const SETUP_TAGS: ReadonlySet<number> = new Set([0, 1, 2, 16, 17, 18, 19, 20, 21, 22, 23, 24]);

/** What follows the tag byte: a u64 amount, and a u8 for the checked forms. */
type Body = 'none' | 'amount' | 'amount_decimals' | 'authority';

/** Instructions by tag byte, with the accounts in the order the program reads them. */
const INSTRUCTIONS: Readonly<
  Record<number, { kind: SplTokenKind; slots: readonly AccountSlot[]; body: Body }>
> = {
  3: { kind: 'transfer', slots: ['source', 'destination', 'owner'], body: 'amount' },
  4: { kind: 'approve', slots: ['source', 'delegate', 'owner'], body: 'amount' },
  5: { kind: 'revoke', slots: ['source', 'owner'], body: 'none' },
  6: { kind: 'set_authority', slots: ['account', 'currentAuthority'], body: 'authority' },
  7: { kind: 'mint_to', slots: ['mint', 'destination', 'currentAuthority'], body: 'amount' },
  8: { kind: 'burn', slots: ['source', 'mint', 'owner'], body: 'amount' },
  9: { kind: 'close_account', slots: ['account', 'destination', 'owner'], body: 'none' },
  10: { kind: 'freeze_account', slots: ['account', 'mint', 'currentAuthority'], body: 'none' },
  11: { kind: 'thaw_account', slots: ['account', 'mint', 'currentAuthority'], body: 'none' },
  12: {
    kind: 'transfer_checked',
    slots: ['source', 'mint', 'destination', 'owner'],
    body: 'amount_decimals',
  },
  13: {
    kind: 'approve_checked',
    slots: ['source', 'mint', 'delegate', 'owner'],
    body: 'amount_decimals',
  },
  14: {
    kind: 'mint_to_checked',
    slots: ['mint', 'destination', 'currentAuthority'],
    body: 'amount_decimals',
  },
  15: { kind: 'burn_checked', slots: ['source', 'mint', 'owner'], body: 'amount_decimals' },
};

const AUTHORITY_TYPES: Readonly<Record<number, SplAuthorityTypeName>> = {
  [AuthorityType.MintTokens]: 'mint_tokens',
  [AuthorityType.FreezeAccount]: 'freeze_account',
  [AuthorityType.AccountOwner]: 'account_owner',
  [AuthorityType.CloseAccount]: 'close_account',
};

type BodyFields = Partial<
  Pick<
    SolanaSplInstruction,
    'amount' | 'decimals' | 'newAuthority' | 'authorityType' | 'isAuthorityRevoked'
  >
>;

/** Null when the data is too short, which the token program rejects too. */
function readBody(body: Body, data: Buffer): BodyFields | null {
  switch (body) {
    case 'none':
      return {};
    case 'amount':
      return data.length < 9 ? null : { amount: data.readBigUInt64LE(1).toString() };
    case 'amount_decimals':
      return data.length < 10
        ? null
        : { amount: data.readBigUInt64LE(1).toString(), decimals: data[9] };
    case 'authority': {
      if (data.length < 3 || data[2] > 1) return null;
      const authorityType = AUTHORITY_TYPES[data[1]] ?? 'other';
      if (data[2] === 0) {
        return { authorityType, newAuthority: null, isAuthorityRevoked: true };
      }
      if (data.length < 35) return null;
      return {
        authorityType,
        newAuthority: new PublicKey(data.subarray(3, 35)).toBase58(),
        isAuthorityRevoked: false,
      };
    }
  }
}

function isTokenProgram(programId: string): boolean {
  return (
    programId === SPL_TOKEN_PROGRAM_ID || programId === SPL_TOKEN_2022_PROGRAM_ID
  );
}

/**
 * Decode one token-program instruction, or return null when it is another
 * program's, of a kind not listed above, or too short to run.
 *
 * The bytes are read here instead of with `decodeInstruction` from
 * `@solana/spl-token`. That one needs every account as a public key, which a
 * v0 transaction does not have for accounts in a lookup table, and it refuses
 * data with spare bytes at the end, which the token program runs anyway.
 * Either way a transfer could hide from this report.
 */
function decodeSplInstruction(
  ix: SolanaInstructionSkeleton,
  instructionIndex: number
): SolanaSplInstruction | null {
  if (!isTokenProgram(ix.programId)) return null;
  const data = Buffer.from(stripHexPrefix(ix.dataHex), 'hex');
  const layout = data.length > 0 ? INSTRUCTIONS[data[0]] : undefined;
  if (!layout || ix.accounts.length < layout.slots.length) return null;
  const body = readBody(layout.body, data);
  if (!body) return null;
  const decoded: SolanaSplInstruction = {
    instructionIndex,
    kind: layout.kind,
    programId: ix.programId,
    isToken2022: ix.programId === SPL_TOKEN_2022_PROGRAM_ID,
    source: null,
    destination: null,
    delegate: null,
    mint: null,
    owner: null,
    amount: null,
    decimals: null,
    account: null,
    currentAuthority: null,
    newAuthority: null,
    authorityType: null,
    isAuthorityRevoked: false,
    ...body,
  };
  layout.slots.forEach((slot, index) => {
    decoded[slot] = ix.accounts[index] || null;
  });
  return decoded;
}

/**
 * Decode the SPL Token and Token-2022 instructions that move, lend, or
 * destroy tokens, or that change who controls an account. Setting up a mint
 * or an account is left out.
 */
export function detectSplTokenInstructions(
  skeleton: SolanaTxSkeleton
): SolanaSplInstruction[] {
  return skeleton.instructions.flatMap((ix, index) => decodeSplInstruction(ix, index) ?? []);
}

/** True for a token instruction that is left out because it cannot do harm. */
export function isSplSetupInstruction(ix: SolanaInstructionSkeleton): boolean {
  return (
    isTokenProgram(ix.programId) &&
    SETUP_TAGS.has(parseInt(stripHexPrefix(ix.dataHex).slice(0, 2), 16))
  );
}

/** True when an approve covers more than anyone could hold. */
export function isUnlimitedSplApproval(ix: SolanaSplInstruction): boolean {
  return (
    ix.delegate !== null &&
    ix.amount !== null &&
    BigInt(ix.amount) >= UNLIMITED_SPL_AMOUNT
  );
}

function isLimitedApproval(ix: SolanaSplInstruction): boolean {
  return ix.delegate !== null && ix.amount !== '0' && !isUnlimitedSplApproval(ix);
}

/** Risk ids for decoded SPL instructions, apart from an unlimited approval. */
export function splTokenRisks(
  found: readonly SolanaSplInstruction[]
): string[] {
  const risks: string[] = [];
  if (found.some((ix) => ix.kind === 'set_authority')) {
    risks.push(SOLANA_AUTHORITY_CHANGE_RISK);
  }
  if (found.some(isLimitedApproval)) risks.push(SOLANA_TOKEN_DELEGATE_RISK);
  if (found.some((ix) => ix.kind === 'close_account' && ix.destination !== ix.owner)) {
    risks.push(SOLANA_CLOSE_TO_OTHER_RISK);
  }
  return risks;
}
