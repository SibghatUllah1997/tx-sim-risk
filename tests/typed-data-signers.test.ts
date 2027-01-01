import { describe, expect, it } from 'vitest';
import { encodeFunctionData, encodePacked, keccak256, parseAbi, size, stringToHex, type Hex } from 'viem';
import {
  assertValidReport,
  diffReports,
  formatPlainTextReport,
  generateJsonReport,
  generateJsonReportFromAny,
  renderHtmlReport,
  type JsonReport,
} from '../src';

const SAFE: Hex = `0x${'5a'.repeat(20)}`;
const OWNER: Hex = `0x${'11'.repeat(20)}`;
const FRIEND: Hex = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const DRAINER: Hex = '0xbad0000000000000000000000000000000000001';
const TOKEN: Hex = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const POSITIONS: Hex = '0xc36442b4a4522e871399cd717abdd847ab11fe88';
const MULTI_SEND: Hex = '0x9641d764fc13c8b624c04430c7356c1c7c8102e2';
const ZERO: Hex = `0x${'0'.repeat(40)}`;
const NONCE32 = `0x${'07'.repeat(32)}`;
const SOON = '1900000000';
const MAX = (1n << 256n) - 1n;

type Json = Record<string, unknown>;
type TypedReport = Extract<JsonReport, { type: 'typed_data' }>;

const ABI = parseAbi([
  'function approve(address spender, uint256 value)',
  'function transfer(address to, uint256 value)',
  'function multiSend(bytes transactions)',
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
]);
const approve = (spender: Hex, amount: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'approve', args: [spender, amount] });
const transfer = (to: Hex, amount: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'transfer', args: [to, amount] });

/** One struct written as its EIP-712 type string, plus the values to sign. */
function message(definition: string, domain: Json, values: Json): Json {
  const [name, fields] = definition.slice(0, -1).split('(') as [string, string];
  return {
    types: {
      [name]: fields.split(',').map((field) => {
        const [type, key] = field.split(' ');
        return { type, name: key };
      }),
    },
    primaryType: name,
    domain,
    message: values,
  };
}

const SAFE_TX =
  'SafeTx(address to,uint256 value,bytes data,uint8 operation,uint256 safeTxGas,uint256 baseGas,uint256 gasPrice,address gasToken,address refundReceiver,uint256 nonce)';
const AUTHORIZATION =
  'WithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)';
const NFT_PERMIT = 'Permit(address spender,uint256 tokenId,uint256 nonce,uint256 deadline)';
const NFT_PERMIT_ALL =
  'PermitForAll(address operator,bool approved,uint256 nonce,uint256 deadline)';
const CANCEL = 'CancelAuthorization(address authorizer,bytes32 nonce)';

const safeTx = (over: Json = {}): Json =>
  message(
    SAFE_TX,
    { chainId: 1, verifyingContract: SAFE },
    {
      to: TOKEN,
      value: '0',
      data: '0x',
      operation: 0,
      safeTxGas: '0',
      baseGas: '0',
      gasPrice: '0',
      gasToken: ZERO,
      refundReceiver: ZERO,
      nonce: 12,
      ...over,
    }
  );

const USDC_DOMAIN = { name: 'USD Coin', version: '2', chainId: 1, verifyingContract: TOKEN };
const authorization = (over: Json = {}, kind = 'Transfer'): Json =>
  message(`${kind}${AUTHORIZATION}`, USDC_DOMAIN, {
    from: OWNER,
    to: FRIEND,
    value: '250',
    validAfter: 0,
    validBefore: SOON,
    nonce: NONCE32,
    ...over,
  });

const POSITIONS_DOMAIN = { name: 'Positions', version: '1', chainId: 1, verifyingContract: POSITIONS };

function report(data: Json): TypedReport {
  const result = generateJsonReportFromAny(JSON.stringify(data));
  if (result?.type !== 'typed_data') throw new Error(`got ${result?.type}`);
  assertValidReport(result);
  renderHtmlReport(result);
  return result;
}
const text = (r: JsonReport): string => formatPlainTextReport(r).join('\n');

it.each([
  ['Safe', SAFE_TX, '0xbb8310d486368db6bd6f849402fdd73ad53d316b5a4b2644ad6efe0f941286d8'],
  ['USDC', `Transfer${AUTHORIZATION}`, '0x7c7c6cdb67a18743f49ec6fa9b35f50d52ed05cbed4cc592e13b44501c1a2267'],
  ['USDC', `Receive${AUTHORIZATION}`, '0xd099cc98ef71107a616c4f0f941f04c322d8e254fe26b3c6668db87aae413de8'],
  ['USDC', CANCEL, '0x158b0a9edf7a828aad02f63cd515c68ef2f50ba807396f6d12842833a1597429'],
  ['ERC-4494', NFT_PERMIT, '0x49ecf333e5b8c95c40fdafc95c1ad136e8914a8fb55e9dc8bb01eaa83a2df9ad'],
])('uses the type hash that %s has on chain: %s', (_, type, hash) => {
  expect(keccak256(stringToHex(type))).toBe(hash);
});

describe('SafeTx: what the owners of a Safe sign', () => {
  it('opens the call and checks it like a sent one', () => {
    const r = report(safeTx({ data: approve(DRAINER, MAX) }));
    expect(r.payload).toMatchObject({
      kind: 'safe_tx',
      owner: SAFE,
      safeTx: {
        type: 'safe_exec',
        payload: { variant: 'safe_tx', to: TOKEN, innerReport: { type: 'erc20_approve' } },
      },
    });
    expect(r.risks).toEqual(['unlimited_approval', 'phishing_spender', 'safe_hidden_grant']);
    expect(r.listedAddresses[0]?.path).toBe('safeTx.innerReport.spender');
    expect(r.simulation.allowances[0]?.owner).toBe(SAFE);
    expect(text(r)).toContain(`Safe: ${SAFE}\nTo: ${TOKEN}\nOperation: call`);
  });

  it('finds the same risks as the execTransaction that follows', () => {
    const data = approve(DRAINER, MAX);
    const sent = generateJsonReport(
      encodeFunctionData({
        abi: ABI,
        functionName: 'execTransaction',
        args: [TOKEN, 0n, data, 0, 0n, 0n, 0n, ZERO, ZERO, `0x${'ab'.repeat(65)}`],
      })
    );
    expect(report(safeTx({ data })).risks).toEqual(sent?.risks);
  });

  it('reads every call of a batch', () => {
    const calls = [transfer(FRIEND, 1n), approve(DRAINER, MAX)].map((data) =>
      encodePacked(
        ['uint8', 'address', 'uint256', 'uint256', 'bytes'],
        [0, TOKEN, 0n, BigInt(size(data)), data]
      ).slice(2)
    );
    const data = encodeFunctionData({
      abi: ABI,
      functionName: 'multiSend',
      args: [`0x${calls.join('')}`],
    });
    const r = report(safeTx({ to: MULTI_SEND, operation: 1, data }));
    expect(r.risks).toContain('phishing_spender');
    expect(r.risks).not.toContain('safe_delegatecall');
    expect(text(r)).toContain('Call [1]');
  });

  it('flags a DelegateCall and a call nobody can read', () => {
    const r = report(safeTx({ to: DRAINER, operation: 1, data: '0x12345678' }));
    expect(r.risks).toEqual(['safe_delegatecall', 'phishing_spender', 'unchecked_call']);
    expect(r.unchecked).toEqual([
      { path: 'safeTx.inner', reason: 'not_decoded', target: DRAINER, selector: '0x12345678' },
    ]);
  });

  it('flags a gas refund, which is a payment of any size', () => {
    const refund = { gasPrice: '1000000', baseGas: '5000000', gasToken: TOKEN };
    const r = report(safeTx({ ...refund, refundReceiver: DRAINER, to: FRIEND, value: '1' }));
    expect(r.risks).toEqual(['safe_gas_refund', 'phishing_spender']);
  });

  it('stays quiet for a plain payment', () => {
    expect(report(safeTx({ to: FRIEND, value: '5' })).risks).toEqual([]);
  });

  it('warns when an old Safe leaves the chain out of its domain', () => {
    const r = report({ ...safeTx({ to: FRIEND, value: '5' }), domain: { verifyingContract: SAFE } });
    expect(r.risks).toEqual(['typed_data_any_chain']);
  });

  it('refuses an operation the Safe does not have', () => {
    expect(() => report(safeTx({ operation: 2 }))).toThrow('message.operation must be 0 or 1');
  });

  it('shows what changed between two versions', () => {
    const diff = diffReports(
      report(safeTx({ data: transfer(FRIEND, 1n) })),
      report(safeTx({ data: transfer(DRAINER, 9n) }))
    );
    expect(diff.addedAddresses).toEqual([{ address: DRAINER, role: 'recipient' }]);
    expect(diff.amountChanges.map((c) => c.field)).toEqual(['safeTx.inner.amount']);
  });
});

describe('EIP-3009: a token transfer that somebody else submits', () => {
  it('reports the payment', () => {
    const r = report(authorization());
    expect(r.risks).toEqual([]);
    expect(r.payload.kind).toBe('erc3009_transfer');
    expect(r.payload.payment).toMatchObject({
      token: TOKEN,
      from: OWNER,
      to: FRIEND,
      amount: '250',
      validBefore: SOON,
      submitter: 'anyone',
    });
    expect(text(r)).toContain(`Pays: 250 of ${TOKEN}`);
  });

  it('checks who gets the money', () => {
    expect(report(authorization({ to: DRAINER })).risks).toEqual(['phishing_spender']);
    expect(report(authorization({ to: ZERO })).risks).toEqual(['burn_to_zero_address']);
  });

  it('knows that only the recipient can submit a receive', () => {
    expect(report(authorization({}, 'Receive')).payload.payment?.submitter).toBe('recipient');
  });

  it('knows a cancel gives nothing away', () => {
    const r = report(message(CANCEL, USDC_DOMAIN, { authorizer: OWNER, nonce: NONCE32 }));
    expect(r.payload).toMatchObject({ kind: 'erc3009_cancel', owner: OWNER, payment: null });
    expect(r.risks).toEqual([]);
  });
});

describe('NFT permits', () => {
  const one = (over: Json = {}): Json =>
    message(NFT_PERMIT, POSITIONS_DOMAIN, {
      spender: FRIEND,
      tokenId: '7',
      nonce: 0,
      deadline: SOON,
      ...over,
    });
  const all = (approved: boolean, operator: Hex = FRIEND): Json =>
    message(NFT_PERMIT_ALL, POSITIONS_DOMAIN, { operator, approved, nonce: 0, deadline: SOON });

  it('is not mistaken for an ERC-20 permit', () => {
    const r = report(one());
    expect(r.payload.kind).toBe('nft_permit');
    expect(r.payload.grants).toMatchObject([
      { kind: 'nft', token: POSITIONS, spender: FRIEND, tokenId: '7', isUnlimited: false },
    ]);
    expect(r.risks).toEqual([]);
    expect(text(r)).toContain(`can take: #7 of ${POSITIONS}`);
  });

  it('checks the spender', () => {
    expect(report(one({ spender: DRAINER })).risks).toEqual(['phishing_spender']);
  });

  it('flags a grant over the whole collection, not its end', () => {
    expect(report(all(true)).risks).toEqual(['erc721_approve_all']);
    expect(text(report(all(true)))).toContain('can take: every token');
    expect(report(all(false, DRAINER)).risks).toEqual([]);
  });
});
