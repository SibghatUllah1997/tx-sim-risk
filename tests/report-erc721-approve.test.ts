import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, serializeTransaction, type Hex } from 'viem';
import {
  PHISHING_SPENDER_RISK,
  SAFE_HIDDEN_GRANT_RISK,
  SAFE_PACKED_SIGNATURE_BYTES,
  UNLIMITED_APPROVAL_RISK,
  formatDetectedHeader,
  formatReportFooter,
  generateJsonReport,
  generateJsonReportFromAny,
  isValidReport,
  renderHtmlReport,
  simulateCalldata,
} from '../src';

const BAYC = '0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d' as const;
const ENS = '0x57f1887a8bf19b14fc0df6fd9b2acc9af147ea85' as const;
const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2' as const;
const OPERATOR = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const;
const PHISHING = '0xbad0000000000000000000000000000000000001' as const;
const ZERO = '0x0000000000000000000000000000000000000000' as const;
const SIG: Hex = `0x${'ab'.repeat(SAFE_PACKED_SIGNATURE_BYTES)}`;

const APPROVE_ABI = parseAbi([
  'function approve(address spender, uint256 value)',
]);
const SAFE_ABI = parseAbi([
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
]);
const MULTICALL3_ABI = parseAbi([
  'function aggregate3((address target, bool allowFailure, bytes callData)[] calls)',
]);

function approve(operator: Hex, tokenId: bigint): Hex {
  return encodeFunctionData({
    abi: APPROVE_ABI,
    functionName: 'approve',
    args: [operator, tokenId],
  });
}

describe('erc721_approve reports', () => {
  it('labels a known NFT target as ERC-721 and does not treat the token id as an allowance', () => {
    const report = generateJsonReport(approve(OPERATOR, 42n), { to: BAYC })!;
    expect(report.type).toBe('erc721_approve');
    if (report.type !== 'erc721_approve') return;
    expect(report.payload).toMatchObject({
      operator: OPERATOR,
      tokenId: '42',
      collection: BAYC,
      classifiedBy: 'nft_catalog',
    });
    expect(report.payload.collectionLabel).toEqual({
      name: 'Bored Ape Yacht Club',
      kind: 'nft',
    });
    expect(report.risks).toEqual([]);
    expect(report.simulation.allowances).toEqual([]);
    expect(report.simulation.notes[0]).toMatch(/token id 42/);
    expect(formatDetectedHeader(report)).toEqual([
      'Detected: ERC-721 approve(address,uint256)',
      `Operator: ${OPERATOR}`,
      'Token id: 42',
      `Collection: ${BAYC}`,
    ]);
    expect(formatReportFooter(report)).toContain(
      'Collection label: Bored Ape Yacht Club (nft)'
    );
    const html = renderHtmlReport(report);
    expect(html).toContain('<code>erc721_approve</code>');
    expect(html).toContain('Bored Ape Yacht Club');
    expect(isValidReport(report)).toBe(true);
  });

  it('does not raise unlimited_approval for an ENS hash token id', () => {
    const tokenId = (1n << 200n) + 99n;
    const asErc20 = generateJsonReport(approve(OPERATOR, tokenId))!;
    expect(asErc20.type).toBe('erc20_approve');
    expect(asErc20.risks).toContain(UNLIMITED_APPROVAL_RISK);

    const report = generateJsonReport(approve(OPERATOR, tokenId), { to: ENS })!;
    expect(report.type).toBe('erc721_approve');
    if (report.type !== 'erc721_approve') return;
    expect(report.payload.tokenId).toBe(tokenId.toString());
    expect(report.payload.classifiedBy).toBe('nft_catalog');
    expect(report.risks).toEqual([]);
    expect(report.simulation.allowances).toEqual([]);
    expect(isValidReport(report)).toBe(true);
  });

  it('reads an Art Blocks-style packed id as ERC-721 without a target', () => {
    const report = generateJsonReport(approve(OPERATOR, 18_000_047n))!;
    expect(report.type).toBe('erc721_approve');
    if (report.type !== 'erc721_approve') return;
    expect(report.payload.tokenId).toBe('18000047');
    expect(report.payload.collection).toBeNull();
    expect(report.payload.classifiedBy).toBe('token_id');
    expect(isValidReport(report)).toBe(true);
  });

  it('keeps a known ERC-20 token as ERC-20 even when the amount looks packed', () => {
    const report = generateJsonReport(approve(OPERATOR, 18_000_047n), {
      to: WETH,
    })!;
    expect(report.type).toBe('erc20_approve');
    if (report.type !== 'erc20_approve') return;
    expect(report.payload.amount).toBe('18000047');
    expect(report.payload.isUnlimitedApproval).toBe(false);
  });

  it('keeps a small amount as ERC-20 when no target is given', () => {
    const report = generateJsonReport(approve(OPERATOR, 42n))!;
    expect(report.type).toBe('erc20_approve');
    if (report.type !== 'erc20_approve') return;
    expect(report.payload.amount).toBe('42');
    expect(report.simulation.allowances[0]?.newValue).toBe('42');
  });

  it('flags a phishing operator, including token id 0 on a known collection', () => {
    const grant = generateJsonReport(approve(PHISHING, 7n), { to: BAYC })!;
    expect(grant.type).toBe('erc721_approve');
    expect(grant.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(grant.listedAddresses.some((hit) => hit.address === PHISHING)).toBe(
      true
    );

    const tokenZero = generateJsonReport(approve(PHISHING, 0n), { to: BAYC })!;
    expect(tokenZero.type).toBe('erc721_approve');
    expect(tokenZero.risks).toEqual([PHISHING_SPENDER_RISK]);

    const revoke = generateJsonReport(approve(PHISHING, 0n))!;
    expect(revoke.type).toBe('erc20_approve');
    expect(revoke.risks).toEqual([]);
  });

  it('treats approve(address(0), tokenId) as clearing that token, not a grant', () => {
    const report = generateJsonReport(approve(ZERO, 42n), { to: BAYC })!;
    expect(report.type).toBe('erc721_approve');
    expect(report.risks).toEqual([]);
    expect(report.listedAddresses).toEqual([]);
  });

  it('classifies an inner Safe call by the NFT it actually calls', () => {
    const data = encodeFunctionData({
      abi: SAFE_ABI,
      functionName: 'execTransaction',
      args: [
        BAYC,
        0n,
        approve(PHISHING, 1n),
        0,
        0n,
        0n,
        0n,
        ZERO,
        ZERO,
        SIG,
      ],
    });
    const report = generateJsonReport(data)!;
    expect(report.type).toBe('safe_exec');
    if (report.type !== 'safe_exec') return;
    expect(report.payload.innerReport?.type).toBe('erc721_approve');
    expect(report.payload.innerReport?.risks).toEqual([PHISHING_SPENDER_RISK]);
    expect(report.risks).toEqual([
      PHISHING_SPENDER_RISK,
      SAFE_HIDDEN_GRANT_RISK,
    ]);
    expect(isValidReport(report)).toBe(true);
  });

  it('classifies a Multicall3 inner call by its target', () => {
    const data = encodeFunctionData({
      abi: MULTICALL3_ABI,
      functionName: 'aggregate3',
      args: [
        [{ target: BAYC, allowFailure: false, callData: approve(OPERATOR, 9n) }],
      ],
    });
    const report = generateJsonReport(data)!;
    expect(report.type).toBe('multicall');
    if (report.type !== 'multicall') return;
    expect(report.payload.calls[0]?.report?.type).toBe('erc721_approve');
    expect(isValidReport(report)).toBe(true);
  });

  it('reads the recipient of a raw tx as the collection', () => {
    const raw = serializeTransaction({
      type: 'eip1559',
      chainId: 1,
      nonce: 7,
      gas: 60_000n,
      maxPriorityFeePerGas: 2_000_000_000n,
      maxFeePerGas: 30_000_000_000n,
      to: BAYC,
      value: 0n,
      data: approve(OPERATOR, 3n),
    });
    const report = generateJsonReportFromAny(raw)!;
    expect(report.type).toBe('erc721_approve');
    if (report.type !== 'erc721_approve') return;
    expect(report.payload.collection).toBe(BAYC);
    expect(report.payload.tokenId).toBe('3');
    expect(isValidReport(report)).toBe(true);
  });
});

describe('ERC-721 approve simulation', () => {
  it('does not record an ERC-20 allowance for a classified NFT approve', () => {
    const nft = simulateCalldata(approve(OPERATOR, 42n), { to: BAYC })!;
    expect(nft.allowances).toEqual([]);
    expect(nft.notes[0]).toMatch(/token id 42/);

    const erc20 = simulateCalldata(approve(OPERATOR, 42n))!;
    expect(erc20.allowances[0]?.newValue).toBe('42');
  });
});
