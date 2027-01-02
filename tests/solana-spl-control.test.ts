import { describe, expect, it } from 'vitest';
import {
  AddressLookupTableAccount,
  Keypair,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import {
  AuthorityType,
  NATIVE_MINT,
  TOKEN_2022_PROGRAM_ID,
  createApproveCheckedInstruction,
  createApproveInstruction,
  createAssociatedTokenAccountIdempotentInstruction,
  createBurnCheckedInstruction,
  createBurnInstruction,
  createCloseAccountInstruction,
  createFreezeAccountInstruction,
  createInitializeAccount3Instruction,
  createMintToCheckedInstruction,
  createMintToInstruction,
  createRevokeInstruction,
  createSetAuthorityInstruction,
  createThawAccountInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import {
  assertValidReport,
  diffReports,
  formatReportFooter,
  generateJsonReportFromAny,
  renderHtmlReport,
  type JsonReport,
} from '../src';

const payer = Keypair.generate();
const owner = payer.publicKey;
const key = (): PublicKey => Keypair.generate().publicKey;
const TABLE = key();
const ALL = (1n << 64n) - 1n;

type SolanaReport = Extract<JsonReport, { type: 'solana_tx' }>;

/** A signed v0 transaction. Accounts in `loaded` come from a lookup table. */
function report(ixs: TransactionInstruction[], loaded: PublicKey[] = []): SolanaReport {
  const table = new AddressLookupTableAccount({
    key: TABLE,
    state: {
      deactivationSlot: ALL,
      lastExtendedSlot: 0,
      lastExtendedSlotStartIndex: 0,
      addresses: loaded,
    },
  });
  const tx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: owner,
      recentBlockhash: PublicKey.default.toBase58(),
      instructions: ixs,
    }).compileToV0Message(loaded.length > 0 ? [table] : [])
  );
  tx.sign([payer]);
  const r = generateJsonReportFromAny(Buffer.from(tx.serialize()).toString('base64'));
  if (r?.type !== 'solana_tx') throw new Error('not a Solana report');
  assertValidReport(r);
  renderHtmlReport(r);
  return r;
}

const spl = (r: SolanaReport) => r.payload.splTokenInstructions;
const withData = (ix: TransactionInstruction, data: Buffer): TransactionInstruction =>
  new TransactionInstruction({ programId: ix.programId, keys: ix.keys, data });

describe('SPL approvals', () => {
  it('flags a delegate that may take everything', () => {
    const source = key();
    const delegate = key();
    const r = report([createApproveInstruction(source, delegate, owner, ALL)]);
    expect(r.risks).toEqual(['unlimited_approval']);
    expect(r.severity).toBe('high');
    expect(spl(r)[0]).toMatchObject({
      kind: 'approve',
      source: source.toBase58(),
      delegate: delegate.toBase58(),
      owner: owner.toBase58(),
      destination: null,
    });
    expect(r.simulation.allowances).toEqual([
      {
        owner: owner.toBase58(),
        spender: delegate.toBase58(),
        mode: 'set',
        delta: null,
        newValue: ALL.toString(),
        wouldRevert: false,
      },
    ]);
    expect(formatReportFooter(r)).toContain(
      `SPL [0] approve (token): ${delegate} may move unlimited from ${source} owner=${owner}`
    );
  });

  it.each([
    [1n << 63n, ['unlimited_approval']],
    [(1n << 63n) - 1n, ['solana_token_delegate']],
    [1n, ['solana_token_delegate']],
    [0n, []],
  ])('draws the line for %s', (amount, risks) => {
    expect(report([createApproveInstruction(key(), key(), owner, amount)]).risks).toEqual(risks);
  });

  it('reads the checked form in Token-2022, where the mint comes second', () => {
    const [source, mint, delegate] = [key(), key(), key()];
    const r = report([
      createApproveCheckedInstruction(
        source, mint, delegate, owner, 500n, 2, [], TOKEN_2022_PROGRAM_ID
      ),
    ]);
    expect(r.risks).toEqual(['solana_token_delegate']);
    expect(spl(r)[0]).toMatchObject({
      kind: 'approve_checked',
      isToken2022: true,
      source: source.toBase58(),
      mint: mint.toBase58(),
      delegate: delegate.toBase58(),
      amount: '500',
      decimals: 2,
    });
  });

  it('is quiet about a revoke', () => {
    const source = key();
    const r = report([createRevokeInstruction(source, owner)]);
    expect(r.risks).toEqual([]);
    expect(spl(r)[0]).toMatchObject({ kind: 'revoke', source: source.toBase58() });
  });
});

describe('closing a token account', () => {
  it('is fine when the owner gets what is left', () => {
    const wrapped = getAssociatedTokenAddressSync(NATIVE_MINT, owner);
    const r = report([createCloseAccountInstruction(wrapped, owner, owner)]);
    expect(r.risks).toEqual([]);
    expect(spl(r)[0]).toMatchObject({ kind: 'close_account', account: wrapped.toBase58() });
  });

  it('is flagged when someone else does', () => {
    const r = report([createCloseAccountInstruction(key(), key(), owner)]);
    expect(r.risks).toEqual(['solana_close_to_other']);
    expect(r.severity).toBe('warn');
  });

  it('is flagged when the fee payer is the one who gets it', () => {
    const victim = key();
    const ix = createCloseAccountInstruction(key(), owner, victim);
    ix.keys[2]!.isSigner = false;
    expect(report([ix]).risks).toEqual(['solana_close_to_other']);
  });
});

describe('the other token instructions', () => {
  it('reads every one the way the library writes it', () => {
    const [account, mint, dest] = [key(), key(), key()];
    const r = report([
      createMintToInstruction(mint, dest, owner, 7n),
      createMintToCheckedInstruction(mint, dest, owner, 8n, 1),
      createBurnInstruction(account, mint, owner, 9n),
      createBurnCheckedInstruction(account, mint, owner, 10n, 3),
      createFreezeAccountInstruction(account, mint, owner),
      createThawAccountInstruction(account, mint, owner),
      createInitializeAccount3Instruction(account, mint, owner),
    ]);
    const [a, m, d, o] = [account, mint, dest, owner].map(String);
    expect(r.risks).toEqual([]);
    expect(spl(r)).toHaveLength(6);
    expect(spl(r)).toMatchObject([
      { kind: 'mint_to', mint: m, destination: d, currentAuthority: o, amount: '7' },
      { kind: 'mint_to_checked', mint: m, destination: d, amount: '8', decimals: 1 },
      { kind: 'burn', source: a, mint: m, owner: o, amount: '9' },
      { kind: 'burn_checked', source: a, mint: m, owner: o, amount: '10', decimals: 3 },
      { kind: 'freeze_account', account: a, mint: m, currentAuthority: o },
      { kind: 'thaw_account', account: a, mint: m, currentAuthority: o },
    ]);
    expect(formatReportFooter(r)).toContain(
      `SPL [3] burn_checked (token): 10 (3 decimals) from ${a} owner=${o} mint=${m}`
    );
  });
});

describe('token instructions that used to be left out', () => {
  it('keeps one whose accounts come from a lookup table', () => {
    const [source, dest, other] = [key(), key(), key()];
    const r = report(
      [
        createTransferInstruction(source, dest, owner, 5n),
        createSetAuthorityInstruction(other, owner, AuthorityType.AccountOwner, dest),
      ],
      [dest, source, other]
    );
    expect(r.payload.accountKeys).not.toContain(source.toBase58());
    expect(r.risks).toEqual(['solana_authority_change']);
    expect(spl(r)).toMatchObject([
      {
        kind: 'transfer',
        source: `lookup:${TABLE}[1]`,
        destination: `lookup:${TABLE}[0]`,
        owner: owner.toBase58(),
      },
      { kind: 'set_authority', account: `lookup:${TABLE}[2]`, newAuthority: dest.toBase58() },
    ]);
  });

  it('counts the writable accounts of a table before the read-only ones', () => {
    const [readOnly, writable] = [key(), key()];
    const r = report(
      [
        new TransactionInstruction({
          programId: key(),
          keys: [
            { pubkey: readOnly, isSigner: false, isWritable: false },
            { pubkey: writable, isSigner: false, isWritable: true },
          ],
          data: Buffer.from([1]),
        }),
      ],
      [readOnly, writable]
    );
    expect(r.payload.instructions[0]!.accounts).toEqual([
      `lookup:${TABLE}[0]`,
      `lookup:${TABLE}[1]`,
    ]);
  });

  it('keeps one with spare bytes at the end', () => {
    const ix = createApproveInstruction(key(), key(), owner, ALL);
    const r = report([withData(ix, Buffer.concat([ix.data, Buffer.from([0])]))]);
    expect(r.risks).toEqual(['unlimited_approval']);
  });

  it('does not guess at one that is cut short or misses an account', () => {
    const ix = createApproveInstruction(key(), key(), owner, ALL);
    expect(spl(report([withData(ix, ix.data.subarray(0, 8))]))).toEqual([]);
    ix.keys.pop();
    expect(spl(report([ix]))).toEqual([]);
  });

  it('does not call a token account wrong when its address is in a lookup table', () => {
    const [wallet, mint] = [key(), key()];
    const ata = getAssociatedTokenAddressSync(mint, wallet);
    const r = report(
      [createAssociatedTokenAccountIdempotentInstruction(owner, ata, wallet, mint)],
      [ata]
    );
    expect(r.payload.associatedTokenAccounts[0]).toMatchObject({
      associatedAccount: `lookup:${TABLE}[0]`,
      matchesDerivation: null,
    });
    expect(r.risks).toEqual([]);
  });
});

describe('comparing two Solana transactions', () => {
  it('keeps the case of the addresses and lists a new delegate', () => {
    const source = key();
    const delegate = key();
    const diff = diffReports(
      report([createTransferInstruction(source, source, owner, 1n)]),
      report([createApproveInstruction(source, delegate, owner, ALL)])
    );
    expect(diff.addedRisks).toEqual(['unlimited_approval']);
    expect(diff.addedAddresses).toEqual([{ address: delegate.toBase58(), role: 'spender' }]);
    expect(diff.removedAddresses).toEqual([{ address: source.toBase58(), role: 'recipient' }]);
  });
});
