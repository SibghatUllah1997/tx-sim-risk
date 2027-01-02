import { describe, expect, it } from 'vitest';
import {
  ComputeBudgetProgram,
  Keypair,
  NONCE_ACCOUNT_LENGTH,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  TOKEN_2022_PROGRAM_ID,
  createInitializeAccount3Instruction,
  createSyncNativeInstruction,
  createTransferCheckedWithFeeInstruction,
  createTransferInstruction,
} from '@solana/spl-token';
import {
  SYSTEM_PROGRAM_ID,
  assertValidReport,
  diffReports,
  formatReportFooter,
  generateJsonReportFromAny,
  renderHtmlReport,
  type JsonReport,
} from '../src';

const payer = Keypair.generate();
const me = payer.publicKey;
const key = (): PublicKey => Keypair.generate().publicKey;
const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

type SolanaReport = Extract<JsonReport, { type: 'solana_tx' }>;

function report(...ixs: TransactionInstruction[]): SolanaReport {
  const tx = new Transaction({
    feePayer: me,
    recentBlockhash: PublicKey.default.toBase58(),
  }).add(...ixs);
  const bytes = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  const r = generateJsonReportFromAny(bytes.toString('base64'));
  if (r?.type !== 'solana_tx') throw new Error('not a Solana report');
  assertValidReport(r);
  renderHtmlReport(r);
  return r;
}

const call = (programId: PublicKey, data: number[]): TransactionInstruction =>
  new TransactionInstruction({
    programId,
    keys: [{ pubkey: me, isSigner: true, isWritable: true }],
    data: Buffer.from(data),
  });

describe('System program instructions', () => {
  it('reads every one the way the library writes it', () => {
    const [account, other, base, program] = [key(), key(), key(), key()];
    const [a, o, p, m] = [account, other, program, me].map(String);
    const seed = 'vault é';
    const r = report(
      SystemProgram.transfer({ fromPubkey: me, toPubkey: other, lamports: 11 }),
      SystemProgram.createAccount({
        fromPubkey: me, newAccountPubkey: account, lamports: 12, space: 165, programId: program,
      }),
      SystemProgram.createAccountWithSeed({
        fromPubkey: me, newAccountPubkey: account, basePubkey: base, seed, lamports: 13, space: 9, programId: program,
      }),
      SystemProgram.transfer({
        fromPubkey: account, basePubkey: base, toPubkey: other, lamports: 14, seed, programId: program,
      }),
      SystemProgram.allocate({ accountPubkey: account, space: 5 }),
      SystemProgram.allocate({ accountPubkey: account, basePubkey: base, seed, space: 5, programId: program }),
      SystemProgram.assign({ accountPubkey: account, basePubkey: base, seed, programId: program }),
      SystemProgram.nonceInitialize({ noncePubkey: account, authorizedPubkey: other }),
      SystemProgram.nonceAdvance({ noncePubkey: account, authorizedPubkey: me }),
      SystemProgram.nonceWithdraw({
        noncePubkey: account, authorizedPubkey: me, toPubkey: other, lamports: 15,
      }),
      SystemProgram.nonceAuthorize({
        noncePubkey: account, authorizedPubkey: me, newAuthorizedPubkey: other,
      })
    );
    expect(r.unchecked).toEqual([]);
    expect(r.risks).toEqual([]);
    expect(r.payload.systemInstructions).toMatchObject([
      { kind: 'transfer', from: m, to: o, lamports: '11', account: null },
      { kind: 'create_account', from: m, account: a, lamports: '12', newOwner: p },
      { kind: 'create_account_with_seed', from: m, account: a, lamports: '13', newOwner: p },
      { kind: 'transfer_with_seed', from: a, to: o, lamports: '14' },
      { kind: 'allocate', account: a, newOwner: null },
      { kind: 'allocate_with_seed', account: a, newOwner: p },
      { kind: 'assign_with_seed', account: a, newOwner: p },
      { kind: 'initialize_nonce', account: a, newAuthority: o },
      { kind: 'advance_nonce', account: a, authority: m },
      { kind: 'withdraw_nonce', from: a, to: o, authority: m, lamports: '15' },
      { kind: 'authorize_nonce', account: a, authority: m, newAuthority: o },
    ]);
    const lines = formatReportFooter(r);
    expect(lines).toContain(`System [0] transfer: 11 lamports from ${m} to ${o}`);
    expect(lines).toContain(`System [1] create_account: ${a} 12 lamports from ${m} owner=${p}`);
    expect(lines).toContain(`System [10] authorize_nonce: ${a} authority=${m} new=${o}`);
  });

  it('does not guess at one that is cut short, misses an account, or is new', () => {
    const transfer = SystemProgram.transfer({ fromPubkey: me, toPubkey: key(), lamports: 1 });
    const cut = new TransactionInstruction({
      programId: transfer.programId, keys: transfer.keys, data: transfer.data.subarray(0, 11),
    });
    const alone = call(SystemProgram.programId, [...transfer.data]);
    const newer = call(SystemProgram.programId, [99, 0, 0, 0]);
    // A seed length far past the end of the data.
    const seed = call(SystemProgram.programId, [10, 0, 0, 0, ...Array<number>(32).fill(1), ...Array<number>(8).fill(255)]);
    const r = report(cut, alone, newer, seed);
    expect(r.payload.systemInstructions).toEqual([]);
    expect(r.unchecked.map((item) => item.path)).toEqual([
      'instruction[0]', 'instruction[1]', 'instruction[2]', 'instruction[3]',
    ]);
    expect(r.unchecked[0]!.target).toBe(SYSTEM_PROGRAM_ID);
  });
});

describe('handing a wallet to a program', () => {
  it('is flagged even though no money moves', () => {
    const program = key();
    const r = report(SystemProgram.assign({ accountPubkey: me, programId: program }));
    expect(r.risks).toEqual(['solana_account_assign']);
    expect(r.severity).toBe('high');
    expect(formatReportFooter(r)).toContain(`System [0] assign: ${me} owner=${program}`);
  });

  it('is flagged when someone else pays the fee, and behind a transfer', () => {
    const r = report(
      SystemProgram.transfer({ fromPubkey: me, toPubkey: key(), lamports: 1 }),
      SystemProgram.allocate({ accountPubkey: key(), space: 0 }),
      SystemProgram.assign({ accountPubkey: key(), programId: key() })
    );
    expect(r.risks).toEqual(['solana_account_assign']);
  });

  it('is nothing when the System program keeps it', () => {
    const r = report(
      SystemProgram.assign({ accountPubkey: me, programId: SystemProgram.programId })
    );
    expect(r.risks).toEqual([]);
  });
});

describe('a durable nonce', () => {
  const advance = () =>
    SystemProgram.nonceAdvance({ noncePubkey: key(), authorizedPubkey: me });
  const pay = () => SystemProgram.transfer({ fromPubkey: me, toPubkey: key(), lamports: 1 });

  it('is flagged when it replaces the blockhash', () => {
    const r = report(advance(), pay());
    expect(r.risks).toEqual(['solana_durable_nonce']);
    expect(r.severity).toBe('warn');
  });

  it('is not when the transaction expires anyway', () => {
    expect(report(pay(), advance()).risks).toEqual([]);
    const create = SystemProgram.createNonceAccount({
      fromPubkey: me, noncePubkey: key(), authorizedPubkey: me, lamports: 1,
    });
    const r = report(...create.instructions);
    expect(r.risks).toEqual([]);
    expect(r.payload.systemInstructions).toHaveLength(2);
    expect(NONCE_ACCOUNT_LENGTH).toBe(80);
  });
});

describe('Solana instructions no rule reads', () => {
  it('are listed instead of passing as clean', () => {
    const program = key();
    const r = report(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
      SystemProgram.transfer({ fromPubkey: me, toPubkey: key(), lamports: 1 }),
      call(program, [1, 2, 3])
    );
    expect(r.risks).toEqual(['unchecked_call']);
    expect(r.unchecked).toEqual([
      {
        path: 'instruction[2]',
        reason: 'not_decoded',
        target: program.toBase58(),
        selector: null,
      },
    ]);
    const line = `instruction[2] to ${program}: no decoder for it`;
    expect(formatReportFooter(r)).toContain(`Not checked: ${line}`);
    expect(renderHtmlReport(r)).toContain(line);
  });

  it('include Token-2022 extensions, such as a transfer with a fee', () => {
    const r = report(
      createTransferCheckedWithFeeInstruction(
        key(), key(), key(), me, 100n, 2, 1n, [], TOKEN_2022_PROGRAM_ID
      ),
      createTransferInstruction(key(), key(), me, 1n)
    );
    expect(r.unchecked.map((item) => item.path)).toEqual(['instruction[0]']);
  });

  it('leave out the ones that cannot touch what someone holds', () => {
    const r = report(
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5 }),
      call(MEMO, [104, 105]),
      createInitializeAccount3Instruction(key(), key(), me),
      createSyncNativeInstruction(key())
    );
    expect(r.unchecked).toEqual([]);
    expect(r.severity).toBe('info');
  });
});

it('shows a changed recipient, amount, or new owner in a diff', () => {
  const [before, after, program] = [key(), key(), key()];
  const diff = diffReports(
    report(SystemProgram.transfer({ fromPubkey: me, toPubkey: before, lamports: 5 })),
    report(
      SystemProgram.transfer({ fromPubkey: me, toPubkey: after, lamports: 6 }),
      SystemProgram.assign({ accountPubkey: me, programId: program })
    )
  );
  expect(diff.addedRisks).toEqual(['solana_account_assign']);
  expect(diff.addedAddresses).toEqual([
    { address: after.toBase58(), role: 'recipient' },
    { address: program.toBase58(), role: 'authority' },
  ]);
  expect(diff.removedAddresses).toEqual([{ address: before.toBase58(), role: 'recipient' }]);
  expect(diff.amountChanges).toEqual([
    { field: 'system[0].lamports', before: '5', after: '6' },
  ]);
});
