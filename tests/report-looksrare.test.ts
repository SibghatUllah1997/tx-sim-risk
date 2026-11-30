import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import {
  LOOKSRARE_HIDDEN_GRANT_RISK,
  LOOKSRARE_SIGNATURES,
  PHISHING_SPENDER_RISK,
  UNLIMITED_APPROVAL_RISK,
  formatDetectedHeader,
  formatReportFooter,
  generateJsonReport,
  isValidReport,
  renderHtmlReport,
} from '../src';

const COLLECTION: Hex = '0xdddddddddddddddddddddddddddddddddddddddd';
const CURRENCY: Hex = '0xcccccccccccccccccccccccccccccccccccccccc';
const SIGNER: Hex = '0x1111111111111111111111111111111111111111';
const RECIPIENT: Hex = '0x3333333333333333333333333333333333333333';
const AFFILIATE: Hex = '0x4444444444444444444444444444444444444444';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';
const ROUTER: Hex = '0x7a250d5630b4cf539739df2c5dacb4c659f2488d';
const PHISHING: Hex = '0xbad0000000000000000000000000000000000001';
const MAKER_SIG: Hex = `0x${'11'.repeat(65)}`;

const ERC20_ABI = parseAbi([
  'function approve(address spender, uint256 value)',
  'function transfer(address to, uint256 value)',
]);
const LOOKSRARE_ABI = parseAbi([
  'function executeTakerAsk((address recipient, bytes additionalParameters) takerAsk, (uint8 quoteType, uint256 globalNonce, uint256 subsetNonce, uint256 orderNonce, uint256 strategyId, uint8 collectionType, address collection, address currency, address signer, uint256 startTime, uint256 endTime, uint256 price, uint256[] itemIds, uint256[] amounts, bytes additionalParameters) makerBid, bytes makerSignature, (bytes32 root, (bytes32 value, uint8 position)[] proof) merkleTree, address affiliate)',
  'function executeTakerBid((address recipient, bytes additionalParameters) takerBid, (uint8 quoteType, uint256 globalNonce, uint256 subsetNonce, uint256 orderNonce, uint256 strategyId, uint8 collectionType, address collection, address currency, address signer, uint256 startTime, uint256 endTime, uint256 price, uint256[] itemIds, uint256[] amounts, bytes additionalParameters) makerAsk, bytes makerSignature, (bytes32 root, (bytes32 value, uint8 position)[] proof) merkleTree, address affiliate)',
  'function executeMultipleTakerBids((address recipient, bytes additionalParameters)[] takerBids, (uint8 quoteType, uint256 globalNonce, uint256 subsetNonce, uint256 orderNonce, uint256 strategyId, uint8 collectionType, address collection, address currency, address signer, uint256 startTime, uint256 endTime, uint256 price, uint256[] itemIds, uint256[] amounts, bytes additionalParameters)[] makerAsks, bytes[] makerSignatures, (bytes32 root, (bytes32 value, uint8 position)[] proof)[] merkleTrees, address affiliate, bool isAtomic)',
]);

const MAX_UINT256 = (1n << 256n) - 1n;

function approve(spender: Hex, value: bigint): Hex {
  return encodeFunctionData({
    abi: ERC20_ABI,
    functionName: 'approve',
    args: [spender, value],
  });
}

function transfer(to: Hex, value: bigint): Hex {
  return encodeFunctionData({
    abi: ERC20_ABI,
    functionName: 'transfer',
    args: [to, value],
  });
}

const baseMaker = {
  quoteType: 1,
  globalNonce: 0n,
  subsetNonce: 0n,
  orderNonce: 1n,
  strategyId: 0n,
  collectionType: 0,
  collection: COLLECTION,
  currency: CURRENCY,
  signer: SIGNER,
  startTime: 1_700_000_000n,
  endTime: 1_900_000_000n,
  price: 10n,
  itemIds: [7n],
  amounts: [1n],
  additionalParameters: '0x' as Hex,
};

function maker(overrides: Partial<typeof baseMaker> = {}) {
  return { ...baseMaker, ...overrides };
}

function taker(opts: { recipient?: Hex; additionalParameters?: Hex } = {}) {
  return {
    recipient: opts.recipient ?? RECIPIENT,
    additionalParameters: opts.additionalParameters ?? ('0x' as Hex),
  };
}

const emptyMerkle = {
  root: `0x${'0'.repeat(64)}` as Hex,
  proof: [] as { value: Hex; position: number }[],
};

function executeTakerBid(
  opts: {
    maker?: Partial<typeof baseMaker>;
    taker?: { recipient?: Hex; additionalParameters?: Hex };
    affiliate?: Hex;
  } = {}
): Hex {
  return encodeFunctionData({
    abi: LOOKSRARE_ABI,
    functionName: 'executeTakerBid',
    args: [
      taker(opts.taker),
      maker(opts.maker),
      MAKER_SIG,
      emptyMerkle,
      opts.affiliate ?? AFFILIATE,
    ],
  });
}

function executeTakerAsk(
  opts: {
    maker?: Partial<typeof baseMaker>;
    taker?: { recipient?: Hex; additionalParameters?: Hex };
    affiliate?: Hex;
  } = {}
): Hex {
  return encodeFunctionData({
    abi: LOOKSRARE_ABI,
    functionName: 'executeTakerAsk',
    args: [
      taker(opts.taker),
      maker({ quoteType: 0, ...opts.maker }),
      MAKER_SIG,
      emptyMerkle,
      opts.affiliate ?? ZERO,
    ],
  });
}

function executeMultiple(
  fills: {
    maker?: Partial<typeof baseMaker>;
    taker?: { recipient?: Hex; additionalParameters?: Hex };
  }[],
  opts: { affiliate?: Hex; isAtomic?: boolean } = {}
): Hex {
  return encodeFunctionData({
    abi: LOOKSRARE_ABI,
    functionName: 'executeMultipleTakerBids',
    args: [
      fills.map((fill) => taker(fill.taker)),
      fills.map((fill) => maker(fill.maker)),
      fills.map(() => MAKER_SIG),
      fills.map(() => emptyMerkle),
      opts.affiliate ?? AFFILIATE,
      opts.isAtomic ?? true,
    ],
  });
}

describe('looksrare reports', () => {
  it('nests an inner approve on taker additionalParameters and rolls the grant up', () => {
    const report = generateJsonReport(
      executeTakerBid({
        taker: { additionalParameters: approve(ROUTER, MAX_UINT256) },
      })
    )!;
    expect(report.type).toBe('looksrare');
    if (report.type !== 'looksrare') return;
    expect(report.payload.variant).toBe('execute_taker_bid');
    expect(report.payload.affiliate).toBe(AFFILIATE);
    expect(report.payload.isAtomic).toBeNull();
    expect(report.payload.fills).toHaveLength(1);
    const fill = report.payload.fills[0]!;
    expect(fill.taker.recipient).toBe(RECIPIENT);
    expect(fill.taker.additionalReport?.type).toBe('erc20_approve');
    expect(fill.taker.additionalReport?.risks).toEqual([UNLIMITED_APPROVAL_RISK]);
    expect(fill.maker.additionalReport).toBeNull();
    expect(report.risks).toEqual([
      UNLIMITED_APPROVAL_RISK,
      LOOKSRARE_HIDDEN_GRANT_RISK,
    ]);
    expect(report.severity).toBe('high');
    expect(fill.taker.additionalDepthLimited).toBe(false);
    expect(isValidReport(report)).toBe(true);
  });

  it('nests a maker-side grant the same way', () => {
    const report = generateJsonReport(
      executeTakerAsk({
        maker: { additionalParameters: approve(ROUTER, 9n) },
      })
    )!;
    expect(report.type).toBe('looksrare');
    if (report.type !== 'looksrare') return;
    expect(report.payload.variant).toBe('execute_taker_ask');
    expect(report.payload.fills[0]?.maker.additionalReport?.type).toBe(
      'erc20_approve'
    );
    expect(report.risks).toEqual([LOOKSRARE_HIDDEN_GRANT_RISK]);
    expect(isValidReport(report)).toBe(true);
  });

  it('keeps a plain inner transfer as info and records the taker-bid note', () => {
    const report = generateJsonReport(
      executeTakerBid({
        taker: { additionalParameters: transfer(RECIPIENT, 9n) },
      })
    )!;
    expect(report.type).toBe('looksrare');
    if (report.type !== 'looksrare') return;
    expect(report.payload.fills[0]?.taker.additionalReport?.type).toBe(
      'erc20_transfer'
    );
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
    expect(
      report.simulation.notes.some((n) => /executeTakerBid/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('lists executeTakerBid fields in the text header', () => {
    const report = generateJsonReport(executeTakerBid())!;
    expect(report.type).toBe('looksrare');
    if (report.type !== 'looksrare') return;
    expect(formatDetectedHeader(report)).toEqual([
      `Detected: LooksRare V2 ${LOOKSRARE_SIGNATURES.execute_taker_bid}`,
      'Fills: 1',
      `Collection: ${COLLECTION}`,
      'Price: 10',
      `Recipient: ${RECIPIENT}`,
    ]);
    expect(report.risks).toEqual([]);
    expect(isValidReport(report)).toBe(true);
  });

  it('notes a nested additionalParameters block in the header', () => {
    const report = generateJsonReport(
      executeTakerBid({
        taker: { additionalParameters: transfer(RECIPIENT, 1n) },
      })
    )!;
    expect(formatDetectedHeader(report)).toContain('Additional parameters: nested');
  });

  it('decodes executeMultipleTakerBids and records the atomic flag', () => {
    const report = generateJsonReport(
      executeMultiple([{ taker: { recipient: RECIPIENT } }, { taker: { recipient: SIGNER } }], {
        isAtomic: false,
      })
    )!;
    expect(report.type).toBe('looksrare');
    if (report.type !== 'looksrare') return;
    expect(report.payload.variant).toBe('execute_multiple_taker_bids');
    expect(report.payload.isAtomic).toBe(false);
    expect(report.payload.fills).toHaveLength(2);
    expect(report.payload.fills[1]?.taker.recipient).toBe(SIGNER);
    expect(
      report.simulation.notes.some((n) => /executeMultipleTakerBids/.test(n))
    ).toBe(true);
    expect(formatDetectedHeader(report)).toContain('Atomic: no');
    expect(isValidReport(report)).toBe(true);
  });

  it('does not raise a hidden-grant warning for a revoke', () => {
    const report = generateJsonReport(
      executeTakerBid({
        taker: { additionalParameters: approve(ROUTER, 0n) },
      })
    )!;
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
  });

  it('prints nested additionalParameters in the text footer and HTML table', () => {
    const report = generateJsonReport(
      executeTakerBid({
        taker: { additionalParameters: approve(ROUTER, MAX_UINT256) },
      })
    )!;
    const footer = formatReportFooter(report);
    expect(
      footer.some((line) =>
        line.startsWith('  Taker parameters: erc20_approve [high:')
      )
    ).toBe(true);
    const html = renderHtmlReport(report);
    expect(html).toContain('<code>looksrare</code>');
    expect(html).toContain('<th>variant</th><td>execute_taker_bid</td>');
    expect(html).toContain('additional parameters');
    expect(html).toContain(UNLIMITED_APPROVAL_RISK);
    expect(html).toContain(LOOKSRARE_HIDDEN_GRANT_RISK);
    expect(html).not.toContain('<script');
  });

  it('flags a phishing-listed taker recipient', () => {
    const report = generateJsonReport(
      executeTakerBid({ taker: { recipient: PHISHING } })
    )!;
    expect(report.type).toBe('looksrare');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing-listed affiliate and skips a zero affiliate', () => {
    const flagged = generateJsonReport(executeTakerAsk({ affiliate: PHISHING }))!;
    expect(flagged.type).toBe('looksrare');
    expect(flagged.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(flagged.severity).toBe('high');
    expect(isValidReport(flagged)).toBe(true);

    const clean = generateJsonReport(executeTakerAsk({ affiliate: ZERO }))!;
    expect(clean.type).toBe('looksrare');
    expect(clean.risks).toEqual([]);
    expect(isValidReport(clean)).toBe(true);
  });
});
