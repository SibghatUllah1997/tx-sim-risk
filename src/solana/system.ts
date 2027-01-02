import { PublicKey, SystemProgram } from '@solana/web3.js';
import { stripHexPrefix } from '../evm/hex';
import type { SolanaInstructionSkeleton, SolanaTxSkeleton } from './skeleton';

/** System program id. */
export const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();

/** Risk id when a SOL account is handed to another program. */
export const SOLANA_ACCOUNT_ASSIGN_RISK = 'solana_account_assign';
/** Risk id when the signed transaction never expires. */
export const SOLANA_DURABLE_NONCE_RISK = 'solana_durable_nonce';

export type SolanaSystemKind =
  | 'create_account'
  | 'assign'
  | 'transfer'
  | 'create_account_with_seed'
  | 'advance_nonce'
  | 'withdraw_nonce'
  | 'initialize_nonce'
  | 'authorize_nonce'
  | 'allocate'
  | 'allocate_with_seed'
  | 'assign_with_seed'
  | 'transfer_with_seed'
  | 'upgrade_nonce';

/** One decoded System program instruction. Fields that do not apply are null. */
export type SolanaSystemInstruction = {
  instructionIndex: number;
  kind: SolanaSystemKind;
  /** The account that pays. */
  from: string | null;
  /** The account that is paid. */
  to: string | null;
  /** The account that is created, handed over, or otherwise changed. */
  account: string | null;
  /** The signer that controls a nonce account. */
  authority: string | null;
  lamports: string | null;
  /** The program that owns the account afterwards. */
  newOwner: string | null;
  /** The key that controls the nonce account afterwards. */
  newAuthority: string | null;
};

type Slot = 'from' | 'to' | 'account' | 'authority';
type Field = 'lamports' | 'newOwner' | 'newAuthority' | 'skip_key' | 'skip_u64' | 'skip_string';

/**
 * Instructions by their u32 tag, with the accounts that matter (slot name to
 * position) and the fields in the order they are serialized.
 */
const INSTRUCTIONS: ReadonlyArray<{
  kind: SolanaSystemKind;
  slots: Partial<Record<Slot, number>>;
  body: readonly Field[];
}> = [
  { kind: 'create_account', slots: { from: 0, account: 1 }, body: ['lamports', 'skip_u64', 'newOwner'] },
  { kind: 'assign', slots: { account: 0 }, body: ['newOwner'] },
  { kind: 'transfer', slots: { from: 0, to: 1 }, body: ['lamports'] },
  {
    kind: 'create_account_with_seed',
    slots: { from: 0, account: 1 },
    body: ['skip_key', 'skip_string', 'lamports', 'skip_u64', 'newOwner'],
  },
  { kind: 'advance_nonce', slots: { account: 0, authority: 2 }, body: [] },
  { kind: 'withdraw_nonce', slots: { from: 0, to: 1, authority: 4 }, body: ['lamports'] },
  { kind: 'initialize_nonce', slots: { account: 0 }, body: ['newAuthority'] },
  { kind: 'authorize_nonce', slots: { account: 0, authority: 1 }, body: ['newAuthority'] },
  { kind: 'allocate', slots: { account: 0 }, body: ['skip_u64'] },
  {
    kind: 'allocate_with_seed',
    slots: { account: 0 },
    body: ['skip_key', 'skip_string', 'skip_u64', 'newOwner'],
  },
  {
    kind: 'assign_with_seed',
    slots: { account: 0 },
    body: ['skip_key', 'skip_string', 'newOwner'],
  },
  {
    kind: 'transfer_with_seed',
    slots: { from: 0, to: 2 },
    body: ['lamports', 'skip_string', 'skip_key'],
  },
  { kind: 'upgrade_nonce', slots: { account: 0 }, body: [] },
];

/**
 * Read the fields after the tag into `target`. Returns false when the data
 * ends too early. Spare bytes at the end are fine, as they are on chain.
 */
function readBody(
  body: readonly Field[],
  data: Buffer,
  target: SolanaSystemInstruction
): boolean {
  let offset = 4;
  const take = (length: number): Buffer | null => {
    if (length > data.length - offset) return null;
    offset += length;
    return data.subarray(offset - length, offset);
  };
  for (const field of body) {
    if (field === 'lamports' || field === 'skip_u64') {
      const bytes = take(8);
      if (!bytes) return false;
      if (field === 'lamports') target.lamports = bytes.readBigUInt64LE().toString();
    } else if (field === 'skip_string') {
      const length = take(8);
      if (!length || !take(Number(length.readBigUInt64LE()))) return false;
    } else {
      const bytes = take(32);
      if (!bytes) return false;
      if (field !== 'skip_key') target[field] = new PublicKey(bytes).toBase58();
    }
  }
  return true;
}

function decodeSystemInstruction(
  ix: SolanaInstructionSkeleton,
  instructionIndex: number
): SolanaSystemInstruction | null {
  if (ix.programId !== SYSTEM_PROGRAM_ID) return null;
  const data = Buffer.from(stripHexPrefix(ix.dataHex), 'hex');
  const layout = data.length < 4 ? undefined : INSTRUCTIONS[data.readUInt32LE()];
  if (!layout) return null;
  const decoded: SolanaSystemInstruction = {
    instructionIndex,
    kind: layout.kind,
    from: null,
    to: null,
    account: null,
    authority: null,
    lamports: null,
    newOwner: null,
    newAuthority: null,
  };
  for (const [slot, position] of Object.entries(layout.slots) as Array<[Slot, number]>) {
    const account = ix.accounts[position];
    if (!account) return null;
    decoded[slot] = account;
  }
  return readBody(layout.body, data, decoded) ? decoded : null;
}

/** Decode every System program instruction in a transaction. */
export function detectSystemInstructions(
  skeleton: SolanaTxSkeleton
): SolanaSystemInstruction[] {
  return skeleton.instructions.flatMap(
    (ix, index) => decodeSystemInstruction(ix, index) ?? []
  );
}

/**
 * Risk ids for System program instructions.
 *
 * Every plain assign to another program is flagged. Programs do assign new
 * accounts to themselves, but from the inside, where a transaction does not
 * show it. One at the top level asks the account's own key to sign it away.
 * The seed forms are left out: an address made from a seed is nobody's wallet.
 *
 * A nonce only replaces the expiring blockhash when it is advanced by the
 * first instruction. Anywhere else the transaction expires as usual.
 */
export function systemRisks(found: readonly SolanaSystemInstruction[]): string[] {
  const risks: string[] = [];
  if (found.some((ix) => ix.kind === 'assign' && ix.newOwner !== SYSTEM_PROGRAM_ID)) {
    risks.push(SOLANA_ACCOUNT_ASSIGN_RISK);
  }
  if (found.some((ix) => ix.kind === 'advance_nonce' && ix.instructionIndex === 0)) {
    risks.push(SOLANA_DURABLE_NONCE_RISK);
  }
  return risks;
}

/** One plain-text line describing a System program instruction. */
export function formatSystemLine(ix: SolanaSystemInstruction): string {
  const parts = [`System [${ix.instructionIndex}] ${ix.kind}:`];
  if (ix.account) parts.push(ix.account);
  if (ix.lamports) parts.push(`${ix.lamports} lamports`);
  if (ix.from) parts.push(`from ${ix.from}`);
  if (ix.to) parts.push(`to ${ix.to}`);
  if (ix.newOwner) parts.push(`owner=${ix.newOwner}`);
  if (ix.authority) parts.push(`authority=${ix.authority}`);
  if (ix.newAuthority) parts.push(`new=${ix.newAuthority}`);
  return parts.join(' ');
}
