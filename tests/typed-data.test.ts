import { describe, it, expect } from 'vitest';
import { keccak256, stringToHex } from 'viem';
import {
  assertValidReport,
  decodeTypedData,
  diffReports,
  formatPlainTextReport,
  generateJsonReportFromAny,
  parseBatchFile,
  renderHtmlReport,
  type JsonReport,
  type ReportOptions,
} from '../src';

const OWNER = `0x${'11'.repeat(20)}`;
const SPENDER = '0x7a250d5630b4cf539739df2c5dacb4c659f2488d';
const TOKEN = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const NFT = `0x${'ee'.repeat(20)}`;
const DRAINER = '0xbad0000000000000000000000000000000000001';
const PERMIT2 = '0x000000000022d473030f116ddee9f6b43ac78ba3';
const SEAPORT = '0x0000000000000068f116a894984e2db1123eb395';
const ZERO = `0x${'0'.repeat(40)}`;
const ZERO32 = `0x${'0'.repeat(64)}`;
const SOON = '1900000000';
const MAX256 = ((1n << 256n) - 1n).toString();
const MAX160 = ((1n << 160n) - 1n).toString();

type Json = Record<string, unknown>;

/** Turn `Name(type field,…)` lines into the JSON a dapp hands to a wallet. */
function typed(definitions: string[], domain: Json, message: Json): Json {
  const structs = definitions.map((line) => {
    const [name, fields] = line.slice(0, -1).split('(') as [string, string];
    return [
      name,
      fields.split(',').map((field) => {
        const [type, key] = field.split(' ');
        return { type, name: key };
      }),
    ] as const;
  });
  return { types: Object.fromEntries(structs), primaryType: structs[0]![0], domain, message };
}

const EIP2612 =
  'Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)';
const DAI =
  'Permit(address holder,address spender,uint256 nonce,uint256 expiry,bool allowed)';
const DETAILS =
  'PermitDetails(address token,uint160 amount,uint48 expiration,uint48 nonce)';
const SINGLE = 'PermitSingle(PermitDetails details,address spender,uint256 sigDeadline)';
const BATCH = 'PermitBatch(PermitDetails[] details,address spender,uint256 sigDeadline)';
const PERMISSIONS = 'TokenPermissions(address token,uint256 amount)';
const TRANSFER =
  'PermitTransferFrom(TokenPermissions permitted,address spender,uint256 nonce,uint256 deadline)';
const BATCH_TRANSFER =
  'PermitBatchTransferFrom(TokenPermissions[] permitted,address spender,uint256 nonce,uint256 deadline)';
const ORDER =
  'OrderComponents(address offerer,address zone,OfferItem[] offer,ConsiderationItem[] consideration,uint8 orderType,uint256 startTime,uint256 endTime,bytes32 zoneHash,uint256 salt,bytes32 conduitKey,uint256 counter)';
const OFFER =
  'OfferItem(uint8 itemType,address token,uint256 identifierOrCriteria,uint256 startAmount,uint256 endAmount)';
const CONSIDERATION =
  'ConsiderationItem(uint8 itemType,address token,uint256 identifierOrCriteria,uint256 startAmount,uint256 endAmount,address recipient)';

const TOKEN_DOMAIN = { name: 'USD Coin', version: '2', chainId: 1, verifyingContract: TOKEN };
const PERMIT2_DOMAIN = { name: 'Permit2', chainId: 1, verifyingContract: PERMIT2 };
const SEAPORT_DOMAIN = {
  name: 'Seaport',
  version: '1.6',
  chainId: 1,
  verifyingContract: SEAPORT,
};

const permit = (over: Json = {}, domain: Json = TOKEN_DOMAIN): Json =>
  typed([EIP2612], domain, {
    owner: OWNER,
    spender: SPENDER,
    value: '100',
    nonce: 0,
    deadline: SOON,
    ...over,
  });

const details = (over: Json = {}): Json => ({
  token: TOKEN,
  amount: '100',
  expiration: SOON,
  nonce: 0,
  ...over,
});

const permitSingle = (over: Json = {}, spender = SPENDER): Json =>
  typed([SINGLE, DETAILS], PERMIT2_DOMAIN, {
    details: details(over),
    spender,
    sigDeadline: SOON,
  });

const item = (itemType: number, token: string, amount: string, end = amount): Json => ({
  itemType,
  token,
  identifierOrCriteria: itemType >= 2 ? '7' : '0',
  startAmount: amount,
  endAmount: end,
});

const orderMessage = (consideration: Json[], over: Json = {}): Json => ({
  offerer: OWNER,
  zone: ZERO,
  offer: [item(2, NFT, '1')],
  consideration,
  orderType: 0,
  startTime: '1767000000',
  endTime: SOON,
  zoneHash: ZERO32,
  salt: '1',
  conduitKey: ZERO32,
  counter: '0',
  ...over,
});

const order = (consideration: Json[], over: Json = {}): Json =>
  typed([ORDER, OFFER, CONSIDERATION], SEAPORT_DOMAIN, orderMessage(consideration, over));

const pay = (amount: string, recipient = OWNER, end = amount): Json => ({
  ...item(0, ZERO, amount, end),
  recipient,
});

type TypedReport = Extract<JsonReport, { type: 'typed_data' }>;

function report(data: Json, options?: ReportOptions): TypedReport {
  const result = generateJsonReportFromAny(JSON.stringify(data), options);
  if (result?.type !== 'typed_data') throw new Error(`got ${result?.type}`);
  assertValidReport(result);
  expect(renderHtmlReport(result)).toContain(result.payload.digest);
  return result;
}

const fails = (data: Json) => expect(() => report(data));

describe('typed data: hashing', () => {
  it('gives the digest from the EIP-712 example', () => {
    const mail = typed(
      ['Mail(Person from,Person to,string contents)', 'Person(string name,address wallet)'],
      {
        name: 'Ether Mail',
        version: '1',
        chainId: 1,
        verifyingContract: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC',
      },
      {
        from: { name: 'Cow', wallet: '0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826' },
        to: { name: 'Bob', wallet: '0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB' },
        contents: 'Hello, Bob!',
      }
    );
    const r = report(mail);
    expect(r.payload.digest).toBe(
      '0xbe609aee343fb3c4b28e1df9e632fca64fcfaede20f02e86244efddf30957bd2'
    );
    expect(r.payload.typeString).toBe(
      'Mail(Person from,Person to,string contents)Person(string name,address wallet)'
    );
  });

  // The type hashes hard-coded in the deployed contracts.
  it.each([
    ['EIP-2612', permit(), '0x6e71edae12b1b97f4d1f60370fef10105fa2faae0126114a169c64845d6126c9'],
    [
      'DAI',
      typed([DAI], TOKEN_DOMAIN, {
        holder: OWNER,
        spender: SPENDER,
        nonce: 0,
        expiry: 0,
        allowed: true,
      }),
      '0xea2aa0a1be11a07ed86d755c93467f4f82362b452371d1ba94d1715123511acb',
    ],
    [
      'Permit2 PermitSingle',
      permitSingle(),
      '0xf3841cd1ff0085026a6327b620b67997ce40f282c88a8e905a7a5626e310f3d0',
    ],
    [
      'Permit2 PermitTransferFrom',
      typed([TRANSFER, PERMISSIONS], PERMIT2_DOMAIN, {
        permitted: { token: TOKEN, amount: '1' },
        spender: SPENDER,
        nonce: 0,
        deadline: SOON,
      }),
      '0x939c21a48a8dbe3a9a2404a1d46691e4d39f6583d6ec6b35714604c986d80106',
    ],
    [
      'Seaport OrderComponents',
      order([pay('1000')]),
      '0xfa445660b7e21515a59617fcd68910b487aa5808b8abda3d78bc85df364b2c2f',
    ],
  ])('matches the %s type hash on chain', (_name, data, hash) => {
    expect(keccak256(stringToHex(report(data).payload.typeString))).toBe(hash);
  });

  it('gives the same digest with or without EIP712Domain in the types', () => {
    const bare = permit();
    const listed = structuredClone(bare) as { types: Json };
    listed.types.EIP712Domain = [
      { name: 'name', type: 'string' },
      { name: 'version', type: 'string' },
      { name: 'chainId', type: 'uint256' },
      { name: 'verifyingContract', type: 'address' },
    ];
    expect(report(listed as Json).payload.digest).toBe(report(bare).payload.digest);
  });
});

describe('typed data: ERC-20 permits', () => {
  it('reads a limited EIP-2612 permit as clean', () => {
    const r = report(permit());
    expect(r.risks).toEqual([]);
    expect(r.payload.owner).toBe(OWNER);
    expect(r.payload.grants).toMatchObject([
      { kind: 'allowance', token: TOKEN, spender: SPENDER, amount: '100', deadline: SOON },
    ]);
  });

  it('flags an unlimited one, and who gets it', () => {
    expect(report(permit({ value: MAX256 })).risks).toEqual(['unlimited_permit']);
    expect(report(permit({ value: `0x${'f'.repeat(64)}` })).risks).toEqual([
      'unlimited_permit',
    ]);
    const r = report(permit({ spender: DRAINER }));
    expect(r.risks).toEqual(['phishing_spender']);
    expect(r.listedAddresses[0]!.path).toBe('grants[0].spender');
    const eoa = report(permit(), { bytecodeByAddress: new Map([[SPENDER, '0x']]) });
    expect(eoa.risks).toEqual(['approval_to_eoa']);
  });

  it('treats a DAI permit as all or nothing', () => {
    const dai = (allowed: boolean, spender = SPENDER) =>
      typed([DAI], TOKEN_DOMAIN, { holder: OWNER, spender, nonce: 1, expiry: 0, allowed });
    const r = report(dai(true));
    expect(r.risks).toEqual(['unlimited_permit']);
    expect(r.payload.grants[0]!.hasNoExpiry).toBe(true);
    // Taking access away from a drainer is a good thing.
    expect(report(dai(false, DRAINER)).risks).toEqual([]);
  });
});

describe('typed data: Permit2', () => {
  it('flags unlimited and endless allowances', () => {
    expect(report(permitSingle()).risks).toEqual([]);
    const r = report(permitSingle({ amount: MAX160, expiration: '281474976710655' }));
    expect(r.risks).toEqual(['unlimited_permit', 'permit2_no_expiry']);
    expect(r.payload.domain.contractLabel?.name).toBe('Permit2');
  });

  it('checks every entry of a batch, not only the first', () => {
    const r = report(
      typed([BATCH, DETAILS], PERMIT2_DOMAIN, {
        details: [details(), details({ token: NFT, amount: MAX160 })],
        spender: SPENDER,
        sigDeadline: SOON,
      })
    );
    expect(r.payload.grants.map((g) => g.isUnlimited)).toEqual([false, true]);
    expect(r.risks).toEqual(['unlimited_permit']);
  });

  it('reads one-time transfers', () => {
    const r = report(
      typed([BATCH_TRANSFER, PERMISSIONS], PERMIT2_DOMAIN, {
        permitted: [
          { token: TOKEN, amount: '5' },
          { token: NFT, amount: '6' },
        ],
        spender: DRAINER,
        nonce: 0,
        deadline: SOON,
      })
    );
    expect(r.payload.grants.map((g) => [g.kind, g.amount])).toEqual([
      ['transfer', '5'],
      ['transfer', '6'],
    ]);
    expect(r.risks).toEqual(['phishing_spender']);
  });

  it('checks a witness transfer and says the witness was not', () => {
    const r = report(
      typed(
        [
          'PermitWitnessTransferFrom(TokenPermissions permitted,address spender,uint256 nonce,uint256 deadline,Swap witness)',
          'Swap(address recipient,uint256 minOut)',
          PERMISSIONS,
        ],
        PERMIT2_DOMAIN,
        {
          permitted: { token: TOKEN, amount: MAX256 },
          spender: SPENDER,
          nonce: 0,
          deadline: SOON,
          witness: { recipient: OWNER, minOut: '1' },
        }
      )
    );
    expect(r.payload.kind).toBe('permit2_transfer');
    expect(r.payload.witnessType).toBe('Swap');
    expect(r.risks).toEqual(['unlimited_permit', 'unchecked_signature']);
    expect(formatPlainTextReport(r).join('\n')).toContain('Not checked: message witness Swap');
  });
});

describe('typed data: Seaport orders', () => {
  const unpaid = ['seaport_unpaid_order'];

  it('accepts a listing that pays the offerer', () => {
    const r = report(order([pay('1000000000000000000'), pay('25000000000000000', NFT)]));
    expect(r.risks).toEqual([]);
    expect(r.payload.orders).toMatchObject([
      { path: '', offerer: OWNER, paysOfferer: true, offer: [{ identifier: '7' }] },
    ]);
  });

  it.each([
    ['nothing back', []],
    ['a zero price', [pay('0')]],
    ['a 1 wei price', [pay('1')]],
    ['a price that falls to zero', [pay('1000000000000000000', OWNER, '0')]],
    ['a price that starts at zero', [pay('0', OWNER, '1000000000000000000')]],
    ['money for someone else', [pay('1000000000000000000', NFT)]],
    ['zero of an NFT', [{ ...item(3, NFT, '0'), recipient: OWNER }]],
  ])('flags %s', (_name, consideration) => {
    const r = report(order(consideration as Json[]));
    expect(r.risks).toEqual(unpaid);
    expect(r.severity).toBe('high');
  });

  it('accepts a bid: tokens out, an NFT back', () => {
    const bid = order([{ ...item(4, NFT, '1'), recipient: OWNER }], {
      offer: [item(1, TOKEN, '5000000')],
    });
    expect(report(bid).risks).toEqual([]);
  });

  it('opens every order of a bulk signature', () => {
    const empty = orderMessage([], { offerer: ZERO, offer: [] });
    const good = orderMessage([pay('1000000000000000000')]);
    const bulk = typed(
      ['BulkOrder(OrderComponents[2][2] tree)', ORDER, OFFER, CONSIDERATION],
      SEAPORT_DOMAIN,
      { tree: [[good, good], [orderMessage([pay('1')]), empty]] }
    );
    const r = report(bulk);
    expect(r.payload.kind).toBe('seaport_order');
    expect(r.payload.orders.map((o) => [o.path, o.paysOfferer])).toEqual([
      ['tree[0][0]', true],
      ['tree[0][1]', true],
      ['tree[1][0]', false],
    ]);
    expect(r.risks).toEqual(unpaid);
  });
});

describe('typed data: what is signed and what is only shown', () => {
  it('reports fields that the type leaves out', () => {
    const { types } = permit();
    const domainType = Object.keys(TOKEN_DOMAIN).map((name) => ({
      name,
      type: name === 'chainId' ? 'uint256' : name === 'verifyingContract' ? 'address' : 'string',
    }));
    const r = report({
      ...permit({ note: 'Sign in to Uniswap' }, { ...TOKEN_DOMAIN, label: 'Safe' }),
      types: { ...(types as Json), EIP712Domain: domainType },
    });
    expect(r.payload.unsignedFields).toEqual(['domain.label', 'message.note']);
    expect(r.risks).toEqual(['typed_data_unsigned_fields']);
  });

  it('never calls a look-alike type a permit', () => {
    // No ERC-20 accepts a signature over this, so it may be anything.
    const r = report(
      typed(
        ['Permit(address owner,address spender,uint256 amount)'],
        TOKEN_DOMAIN,
        { owner: OWNER, spender: SPENDER, amount: '1' }
      )
    );
    expect(r.payload.kind).toBe('unknown');
    expect(r.payload.grants).toEqual([]);
    expect(r.risks).toEqual(['unchecked_signature']);
    expect(r.unchecked).toEqual([
      { path: 'message', reason: 'not_decoded', target: TOKEN, selector: null },
    ]);
  });

  it('refuses a field name that spells out another type', () => {
    const data = permit() as { types: Record<string, Json[]> };
    data.types.Permit = [{ type: 'address', name: 'owner,address spender' }];
    fails(data as Json).toThrow(/invalid field/);
  });

  it('flags a domain without a chain, unless the salt can carry it', () => {
    const { chainId: _, ...domain } = TOKEN_DOMAIN;
    expect(report(permit({}, domain)).risks).toEqual(['typed_data_any_chain']);
    expect(report(permit({}, { ...domain, salt: ZERO32 })).risks).toEqual([]);
  });

  it('does not count a chain id that the domain type leaves out', () => {
    const data = permit() as { types: Json };
    data.types.EIP712Domain = [{ name: 'verifyingContract', type: 'address' }];
    const r = report(data as Json);
    expect(r.payload.domain.chainId).toBeNull();
    expect(r.risks).toEqual(['typed_data_any_chain', 'typed_data_unsigned_fields']);
  });
});

describe('typed data: input that cannot be signed as it stands', () => {
  it.each([
    ['a missing field', permit({ deadline: undefined }), /message\.deadline is missing/],
    ['a short address', permit({ spender: '0x1234' }), /message\.spender is not 20 hex bytes/],
    ['a negative amount', permit({ value: '-1' }), /message\.value does not fit in uint256/],
    ['an amount that is too big', permitSingle({ amount: MAX256 }), /does not fit in uint160/],
    ['a fraction', permit({ value: 1.5 }), /too large|not a whole/],
    ['no types', { ...permit(), types: undefined }, /needs a "types" object/],
    ['a wrong primary type', { ...permit(), primaryType: 'Permit2' }, /"primaryType" is not/],
    [
      'an unknown field type',
      typed(['Thing(uint256x value)'], TOKEN_DOMAIN, { value: 1 }),
      /unknown type "uint256x"/,
    ],
  ])('rejects %s', (_name, data, message) => {
    fails(data as Json).toThrow(message);
  });

  it('refuses a number that JSON has already rounded', () => {
    const text = JSON.stringify(permit()).replace('"100"', MAX256);
    expect(() => generateJsonReportFromAny(text)).toThrow(/put it in quotes/);
  });

  it('stops at types that never end', () => {
    let node: Json = { next: [] };
    for (let i = 0; i < 40; i++) node = { next: [node] };
    fails(typed(['Node(Node[] next)'], TOKEN_DOMAIN, node)).toThrow(/nested too deep/);
  });

  it('leaves other input to the other decoders', () => {
    expect(decodeTypedData('0x095ea7b3')).toBeNull();
    expect(() => decodeTypedData('{oops')).toThrow(/not valid JSON/);
  });
});

describe('typed data: in the rest of the tool', () => {
  it('prints who can take what', () => {
    const text = formatPlainTextReport(
      report(permitSingle({ amount: MAX160 }, DRAINER))
    ).join('\n');
    expect(text).toContain('Detected: EIP-712 message to sign, PermitSingle');
    expect(text).toContain(`Spender: ${DRAINER} (unknown)`);
    expect(text).toContain(`can take: unlimited of ${TOKEN}`);
    expect(text).toContain('Signing this sends no transaction');
    const listing = formatPlainTextReport(report(order([pay('5')]))).join('\n');
    expect(listing).toContain(`gives: erc721 ${NFT} #7 x1`);
    expect(listing).toContain('pays: 5 wei to the offerer');
  });

  it('diffs two versions of a message', () => {
    const diff = diffReports(
      report(permit()),
      report(permit({ spender: DRAINER, value: MAX256 }))
    );
    expect(diff.addedAddresses).toEqual([{ address: DRAINER, role: 'spender' }]);
    expect(diff.amountChanges.map((c) => c.field)).toEqual(['grants[0].amount']);
    expect(diff.addedRisks).toEqual(['unlimited_permit', 'phishing_spender']);
  });

  it('takes one message per line in a batch file, # included', () => {
    const line = JSON.stringify(permit({}, { ...TOKEN_DOMAIN, name: 'Token #1' }));
    expect(parseBatchFile(`# messages\n${line}\n0xabcd # call\n`)).toEqual([line, '0xabcd']);
  });
});
