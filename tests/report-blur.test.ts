import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import {
  BLUR_HIDDEN_GRANT_RISK,
  BLUR_SIGNATURES,
  PHISHING_SPENDER_RISK,
  UNLIMITED_APPROVAL_RISK,
  formatDetectedHeader,
  formatReportFooter,
  generateJsonReport,
  isValidReport,
  renderHtmlReport,
} from '../src';

const SELLER: Hex = '0x1111111111111111111111111111111111111111';
const BUYER: Hex = '0x2222222222222222222222222222222222222222';
const COLLECTION: Hex = '0xdddddddddddddddddddddddddddddddddddddddd';
const POLICY: Hex = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const PAYMENT: Hex = '0xcccccccccccccccccccccccccccccccccccccccc';
const FEE_TO: Hex = '0x4444444444444444444444444444444444444444';
const ROUTER: Hex = '0x7a250d5630b4cf539739df2c5dacb4c659f2488d';
const PHISHING: Hex = '0xbad0000000000000000000000000000000000001';
const WORD: Hex = `0x${'ab'.repeat(32)}`;

const ERC20_ABI = parseAbi([
  'function approve(address spender, uint256 value)',
  'function transfer(address to, uint256 value)',
]);
const BLUR_ABI = parseAbi([
  'function execute(((address trader, uint8 side, address matchingPolicy, address collection, uint256 tokenId, uint256 amount, address paymentToken, uint256 price, uint256 listingTime, uint256 expirationTime, (uint16 rate, address recipient)[] fees, uint256 salt, bytes extraParams) order, uint8 v, bytes32 r, bytes32 s, bytes extraSignature, uint8 signatureVersion, uint256 blockNumber) sell, ((address trader, uint8 side, address matchingPolicy, address collection, uint256 tokenId, uint256 amount, address paymentToken, uint256 price, uint256 listingTime, uint256 expirationTime, (uint16 rate, address recipient)[] fees, uint256 salt, bytes extraParams) order, uint8 v, bytes32 r, bytes32 s, bytes extraSignature, uint8 signatureVersion, uint256 blockNumber) buy)',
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

function order(
  role: 'sell' | 'buy',
  overrides: Record<string, unknown> = {}
) {
  return {
    trader: role === 'sell' ? SELLER : BUYER,
    side: role === 'sell' ? 1 : 0,
    matchingPolicy: POLICY,
    collection: COLLECTION,
    tokenId: 7n,
    amount: 1n,
    paymentToken: PAYMENT,
    price: 10n,
    listingTime: 1_700_000_000n,
    expirationTime: 1_900_000_000n,
    fees: [{ rate: 50, recipient: FEE_TO }],
    salt: 1n,
    extraParams: '0x' as Hex,
    ...overrides,
  };
}

function input(
  role: 'sell' | 'buy',
  opts: { order?: Record<string, unknown>; extraSignature?: Hex } = {}
) {
  return {
    order: order(role, opts.order ?? {}),
    v: 27,
    r: WORD,
    s: WORD,
    extraSignature: opts.extraSignature ?? ('0x' as Hex),
    signatureVersion: 0,
    blockNumber: 19_000_000n,
  };
}

function execute(opts: {
  sell?: { order?: Record<string, unknown>; extraSignature?: Hex };
  buy?: { order?: Record<string, unknown>; extraSignature?: Hex };
} = {}): Hex {
  return encodeFunctionData({
    abi: BLUR_ABI,
    functionName: 'execute',
    args: [input('sell', opts.sell), input('buy', opts.buy)],
  });
}

describe('blur reports', () => {
  it('nests an inner approve on sell extraParams and rolls the grant up', () => {
    const report = generateJsonReport(
      execute({ sell: { order: { extraParams: approve(ROUTER, MAX_UINT256) } } })
    )!;
    expect(report.type).toBe('blur');
    if (report.type !== 'blur') return;
    expect(report.payload.variant).toBe('execute');
    expect(report.payload.signature).toBe(BLUR_SIGNATURES.execute);
    expect(report.payload.sell.order.trader).toBe(SELLER);
    expect(report.payload.buy.order.trader).toBe(BUYER);
    expect(report.payload.sell.order.extraParamsReport?.type).toBe(
      'erc20_approve'
    );
    expect(report.payload.sell.order.extraParamsReport?.risks).toEqual([
      UNLIMITED_APPROVAL_RISK,
    ]);
    expect(report.payload.buy.extraSignatureReport).toBeNull();
    expect(report.risks).toEqual([
      UNLIMITED_APPROVAL_RISK,
      BLUR_HIDDEN_GRANT_RISK,
    ]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('nests a buy-side grant inside extraSignature the same way', () => {
    const report = generateJsonReport(
      execute({ buy: { extraSignature: approve(ROUTER, 9n) } })
    )!;
    expect(report.type).toBe('blur');
    if (report.type !== 'blur') return;
    expect(report.payload.buy.extraSignatureReport?.type).toBe('erc20_approve');
    expect(report.risks).toEqual([BLUR_HIDDEN_GRANT_RISK]);
    expect(isValidReport(report)).toBe(true);
  });

  it('keeps a plain inner transfer as info and records the execute note', () => {
    const report = generateJsonReport(
      execute({ sell: { order: { extraParams: transfer(BUYER, 9n) } } })
    )!;
    expect(report.type).toBe('blur');
    if (report.type !== 'blur') return;
    expect(report.payload.sell.order.extraParamsReport?.type).toBe(
      'erc20_transfer'
    );
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
    expect(
      report.simulation.notes.some((n) => /Blur Exchange/.test(n))
    ).toBe(true);
    expect(isValidReport(report)).toBe(true);
  });

  it('lists execute fields in the text header', () => {
    const report = generateJsonReport(execute())!;
    expect(report.type).toBe('blur');
    if (report.type !== 'blur') return;
    expect(formatDetectedHeader(report)).toEqual([
      `Detected: Blur Exchange ${BLUR_SIGNATURES.execute}`,
      `Collection: ${COLLECTION}`,
      'Price: 10',
      `Sell trader: ${SELLER}`,
      `Buy trader: ${BUYER}`,
    ]);
    expect(report.risks).toEqual([]);
    expect(isValidReport(report)).toBe(true);
  });

  it('notes nested extra data in the header', () => {
    const report = generateJsonReport(
      execute({ sell: { order: { extraParams: transfer(BUYER, 1n) } } })
    )!;
    expect(formatDetectedHeader(report)).toContain('Extra data: nested');
  });

  it('does not raise a hidden-grant warning for a revoke', () => {
    const report = generateJsonReport(
      execute({ sell: { order: { extraParams: approve(ROUTER, 0n) } } })
    )!;
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
  });

  it('prints nested extra data in the text footer and HTML table', () => {
    const report = generateJsonReport(
      execute({ sell: { order: { extraParams: approve(ROUTER, MAX_UINT256) } } })
    )!;
    const footer = formatReportFooter(report);
    expect(
      footer.some((line) =>
        line.includes('Extra params: erc20_approve [high:')
      )
    ).toBe(true);
    const html = renderHtmlReport(report);
    expect(html).toContain('<code>blur</code>');
    expect(html).toContain('<th>variant</th><td>execute</td>');
    expect(html).toContain('extra data');
    expect(html).toContain(UNLIMITED_APPROVAL_RISK);
    expect(html).toContain(BLUR_HIDDEN_GRANT_RISK);
    expect(html).not.toContain('<script');
  });

  it('flags a phishing-listed trader', () => {
    const report = generateJsonReport(
      execute({ sell: { order: { trader: PHISHING } } })
    )!;
    expect(report.type).toBe('blur');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing-listed fee recipient', () => {
    const report = generateJsonReport(
      execute({
        buy: { order: { fees: [{ rate: 25, recipient: PHISHING }] } },
      })
    )!;
    expect(report.type).toBe('blur');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });
});
