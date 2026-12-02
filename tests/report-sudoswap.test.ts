import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import {
  PHISHING_SPENDER_RISK,
  SUDOSWAP_SIGNATURES,
  SUDOSWAP_ZERO_MIN_OUTPUT_RISK,
  formatDetectedHeader,
  formatReportFooter,
  renderHtmlReport,
  generateJsonReport,
  isValidReport,
} from '../src';

const PAIR_A: Hex = '0x1111111111111111111111111111111111111111';
const PAIR_B: Hex = '0x2222222222222222222222222222222222222222';
const ME: Hex = '0x3333333333333333333333333333333333333333';
const OTHER: Hex = '0x4444444444444444444444444444444444444444';
const PHISHING: Hex = '0xbad0000000000000000000000000000000000001';
const DEADLINE = 1_900_000_000n;

const ABI = parseAbi([
  'function swapETHForAnyNFTs((address pair, uint256 numItems)[] swapList, address ethRecipient, address nftRecipient, uint256 deadline)',
  'function swapETHForSpecificNFTs((address pair, uint256[] nftIds)[] swapList, address ethRecipient, address nftRecipient, uint256 deadline)',
  'function swapNFTsForToken((address pair, uint256[] nftIds)[] swapList, uint256 minOutput, address tokenRecipient, uint256 deadline)',
  'function swapERC20ForSpecificNFTs((address pair, uint256[] nftIds)[] swapList, uint256 inputAmount, address nftRecipient, uint256 deadline)',
  'function robustSwapETHForSpecificNFTs(((address pair, uint256[] nftIds) swapInfo, uint256 maxCost)[] swapList, address ethRecipient, address nftRecipient, uint256 deadline)',
  'function robustSwapNFTsForToken(((address pair, uint256[] nftIds) swapInfo, uint256 minOutput)[] swapList, address tokenRecipient, uint256 deadline)',
]);

function encode(functionName: string, args: unknown[]): Hex {
  return encodeFunctionData({
    abi: ABI,
    functionName,
    args,
  } as Parameters<typeof encodeFunctionData>[0]);
}

describe('sudoswap reports', () => {
  it('reports a buy of specific NFTs with both recipients', () => {
    const report = generateJsonReport(
      encode('swapETHForSpecificNFTs', [
        [
          { pair: PAIR_A, nftIds: [1n, 2n] },
          { pair: PAIR_B, nftIds: [9n] },
        ],
        ME,
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('sudoswap');
    if (report.type !== 'sudoswap') return;
    expect(report.payload.variant).toBe('swapETHForSpecificNFTs');
    expect(report.payload.signature).toBe(
      SUDOSWAP_SIGNATURES.swapETHForSpecificNFTs
    );
    expect(report.payload.direction).toBe('buy');
    expect(report.payload.swaps.map((s) => s.pair)).toEqual([PAIR_A, PAIR_B]);
    expect(report.payload.swaps[0].nftIds).toEqual(['1', '2']);
    expect(report.payload.ethRecipient?.address).toBe(ME);
    expect(report.payload.nftRecipient?.address).toBe(OTHER);
    expect(report.payload.tokenRecipient).toBeNull();
    expect(report.payload.deadline).toBe(DEADLINE.toString());
    expect(report.risks).toEqual([]);
    expect(report.severity).toBe('info');
    expect(report.simulation.notes.some((n) => /Sudoswap pairs/.test(n))).toBe(
      true
    );
    expect(isValidReport(report)).toBe(true);
  });

  it('reports a buy of any NFTs by count', () => {
    const report = generateJsonReport(
      encode('swapETHForAnyNFTs', [
        [{ pair: PAIR_A, numItems: 3n }],
        ME,
        ME,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('sudoswap');
    if (report.type !== 'sudoswap') return;
    expect(report.payload.swaps[0].numItems).toBe('3');
    expect(report.payload.swaps[0].nftIds).toEqual([]);
    expect(isValidReport(report)).toBe(true);
  });

  it('reports a sale with its minimum output and token recipient', () => {
    const report = generateJsonReport(
      encode('swapNFTsForToken', [
        [{ pair: PAIR_A, nftIds: [5n] }],
        1_000n,
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('sudoswap');
    if (report.type !== 'sudoswap') return;
    expect(report.payload.direction).toBe('sell');
    expect(report.payload.minOutput).toBe('1000');
    expect(report.payload.tokenRecipient?.address).toBe(OTHER);
    expect(report.payload.nftRecipient).toBeNull();
    expect(report.simulation.notes.some((n) => /sells the sender/.test(n))).toBe(
      true
    );
    expect(isValidReport(report)).toBe(true);
  });

  it('keeps per-pair limits on robust calls', () => {
    const buy = generateJsonReport(
      encode('robustSwapETHForSpecificNFTs', [
        [{ swapInfo: { pair: PAIR_A, nftIds: [1n] }, maxCost: 50n }],
        ME,
        ME,
        DEADLINE,
      ])
    )!;
    expect(buy.type).toBe('sudoswap');
    if (buy.type !== 'sudoswap') return;
    expect(buy.payload.swaps[0].maxCost).toBe('50');
    expect(isValidReport(buy)).toBe(true);

    const sell = generateJsonReport(
      encode('robustSwapNFTsForToken', [
        [
          { swapInfo: { pair: PAIR_A, nftIds: [1n] }, minOutput: 7n },
          { swapInfo: { pair: PAIR_B, nftIds: [2n] }, minOutput: 8n },
        ],
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(sell.type).toBe('sudoswap');
    if (sell.type !== 'sudoswap') return;
    expect(sell.payload.swaps.map((s) => s.minOutput)).toEqual(['7', '8']);
    expect(isValidReport(sell)).toBe(true);
  });

  it('lists router fields in the text header', () => {
    const report = generateJsonReport(
      encode('swapERC20ForSpecificNFTs', [
        [{ pair: PAIR_A, nftIds: [4n] }],
        77n,
        ME,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('sudoswap');
    if (report.type !== 'sudoswap') return;
    expect(report.payload.inputAmount).toBe('77');
    expect(formatDetectedHeader(report)).toEqual([
      `Detected: Sudoswap router ${SUDOSWAP_SIGNATURES.swapERC20ForSpecificNFTs}`,
      'Direction: buy NFTs',
      'Pairs: 1',
    ]);
  });

  it('warns when a sale accepts any output', () => {
    const report = generateJsonReport(
      encode('swapNFTsForToken', [
        [{ pair: PAIR_A, nftIds: [5n] }],
        0n,
        ME,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('sudoswap');
    expect(report.risks).toEqual([SUDOSWAP_ZERO_MIN_OUTPUT_RISK]);
    expect(report.severity).toBe('warn');
    expect(report.riskDetails[0].id).toBe(SUDOSWAP_ZERO_MIN_OUTPUT_RISK);
    expect(isValidReport(report)).toBe(true);
  });

  it('warns when any robust sale pair has a zero floor', () => {
    const report = generateJsonReport(
      encode('robustSwapNFTsForToken', [
        [
          { swapInfo: { pair: PAIR_A, nftIds: [1n] }, minOutput: 7n },
          { swapInfo: { pair: PAIR_B, nftIds: [2n] }, minOutput: 0n },
        ],
        ME,
        DEADLINE,
      ])
    )!;
    expect(report.risks).toEqual([SUDOSWAP_ZERO_MIN_OUTPUT_RISK]);
  });

  it('stays quiet for buys and for sales with a floor', () => {
    const buy = generateJsonReport(
      encode('swapETHForSpecificNFTs', [
        [{ pair: PAIR_A, nftIds: [1n] }],
        ME,
        ME,
        DEADLINE,
      ])
    )!;
    expect(buy.risks).toEqual([]);
    const sale = generateJsonReport(
      encode('swapNFTsForToken', [
        [{ pair: PAIR_A, nftIds: [1n] }],
        1n,
        ME,
        DEADLINE,
      ])
    )!;
    expect(sale.risks).toEqual([]);
    expect(sale.severity).toBe('info');
  });

  it('flags a phishing-listed pair', () => {
    const report = generateJsonReport(
      encode('swapETHForSpecificNFTs', [
        [{ pair: PHISHING, nftIds: [1n] }],
        ME,
        ME,
        DEADLINE,
      ])
    )!;
    expect(report.type).toBe('sudoswap');
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('flags a phishing-listed NFT recipient on a buy', () => {
    const report = generateJsonReport(
      encode('swapETHForSpecificNFTs', [
        [{ pair: PAIR_A, nftIds: [1n] }],
        ME,
        PHISHING,
        DEADLINE,
      ])
    )!;
    expect(report.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.severity).toBe('high');
  });

  it('flags a phishing-listed payment recipient on a sale, next to a zero floor', () => {
    const report = generateJsonReport(
      encode('swapNFTsForToken', [
        [{ pair: PAIR_A, nftIds: [1n] }],
        0n,
        PHISHING,
        DEADLINE,
      ])
    )!;
    expect(report.risks).toEqual([
      PHISHING_SPENDER_RISK,
      SUDOSWAP_ZERO_MIN_OUTPUT_RISK,
    ]);
    expect(report.severity).toBe('high');
    expect(isValidReport(report)).toBe(true);
  });

  it('prints pairs, recipients and limits in the footer', () => {
    const report = generateJsonReport(
      encode('swapNFTsForToken', [
        [{ pair: PAIR_A, nftIds: [5n, 6n] }],
        1_000n,
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(formatReportFooter(report)).toEqual(
      expect.arrayContaining([
        `Pair [0] ${PAIR_A} ids=5,6`,
        `Payment to: ${OTHER}`,
        'Minimum output: 1000',
        `Deadline: ${DEADLINE}`,
      ])
    );
  });

  it('renders the fill in the HTML table without raw markup', () => {
    const report = generateJsonReport(
      encode('swapETHForAnyNFTs', [
        [{ pair: PAIR_A, numItems: 2n }],
        ME,
        OTHER,
        DEADLINE,
      ])
    )!;
    const html = renderHtmlReport(report);
    expect(html).toContain('<code>sudoswap</code>');
    expect(html).toContain('<th>direction</th><td>buy</td>');
    expect(html).toContain(`<th>pair 0</th><td>${PAIR_A} items=2</td>`);
    expect(html).toContain(`<th>nft recipient</th><td>${OTHER}</td>`);
    expect(html).not.toContain('<script');
  });
});
