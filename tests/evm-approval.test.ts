import { describe, it, expect } from 'vitest';
import {
  classifyApprove,
  decodeApprove,
  decodeErc20Approve,
  isUnlimitedErc20Approval,
  looksLikeErc721TokenId,
} from '../src';

function pad32Bytes(hexNoPrefix: string): string {
  return hexNoPrefix.padStart(64, '0');
}

describe('ERC-20 approve decoder', () => {
  it('decodes unlimited approval correctly', () => {
    const selector = '095ea7b3';
    const spender = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const spenderWord = pad32Bytes(`000000000000000000000000${spender}`);
    const amountWord = 'f'.repeat(64); // max uint256
    const data = `0x${selector}${spenderWord}${amountWord}`;

    const decoded = decodeErc20Approve(data)!;
    expect(decoded.method).toBe('erc20_approve');
    expect(decoded.spender).toBe(`0x${spender}`);
    expect(decoded.amount).toBe((1n << 256n) - 1n);
    expect(decoded.isUnlimitedApproval).toBe(true);
    expect(isUnlimitedErc20Approval(data)).toBe(true);
  });

  it('decodes finite approval correctly', () => {
    const selector = '095ea7b3';
    const spender = '1111111111111111111111111111111111111111';
    const spenderWord = pad32Bytes(`000000000000000000000000${spender}`);
    const amount = 1000n;
    const amountWord = pad32Bytes(amount.toString(16));
    const data = `0x${selector}${spenderWord}${amountWord}`;

    const decoded = decodeErc20Approve(data)!;
    expect(decoded.spender).toBe(`0x${spender}`);
    expect(decoded.amount).toBe(amount);
    expect(decoded.isUnlimitedApproval).toBe(false);
    expect(isUnlimitedErc20Approval(data)).toBe(false);
  });

  it('returns null for non-approve selector', () => {
    const selector = 'a9059cbb'; // transfer(address,uint256)
    const dummyWord = '0'.repeat(64);
    const data = `0x${selector}${dummyWord}${dummyWord}`;
    const decoded = decodeErc20Approve(data);
    expect(decoded).toBeNull();
  });

  it('throws on invalid hex', () => {
    expect(() => decodeErc20Approve('0xzzzz')).toThrowError(/invalid hex/i);
  });

  it('throws when the approve selector is present but arguments are truncated', () => {
    expect(() => decodeErc20Approve('0x095ea7b3' + '00'.repeat(20))).toThrowError(
      /data too short for approve/i
    );
  });
});

const BAYC = '0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d';
const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const ENS = '0x57f1887a8bf19b14fc0df6fd9b2acc9af147ea85';
const UNKNOWN = '0x1111111111111111111111111111111111111111';
const OPERATOR = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function approveCall(operatorNo0x: string, amountHex: string): string {
  return `0x095ea7b3${pad32Bytes(`000000000000000000000000${operatorNo0x}`)}${pad32Bytes(amountHex)}`;
}

describe('ERC-20 vs ERC-721 approve classification', () => {
  it('keeps a small amount as ERC-20 when the target is missing', () => {
    expect(looksLikeErc721TokenId(42n)).toBe(false);
    expect(looksLikeErc721TokenId(0n)).toBe(false);
    expect(looksLikeErc721TokenId((1n << 256n) - 1n)).toBe(false);
    expect(classifyApprove(42n)).toEqual({ kind: 'erc20', reason: 'default' });
    const decoded = decodeApprove(approveCall(OPERATOR, '2a'))!;
    expect(decoded.method).toBe('erc20_approve');
    if (decoded.method !== 'erc20_approve') return;
    expect(decoded.amount).toBe(42n);
    expect(decoded.isUnlimitedApproval).toBe(false);
  });

  it('reads a known NFT target as ERC-721, including token id 0 and hash ids', () => {
    expect(classifyApprove(0n, { to: BAYC })).toEqual({
      kind: 'erc721',
      reason: 'nft_catalog',
    });
    const punkZero = decodeApprove(approveCall(OPERATOR, '0'), { to: BAYC })!;
    expect(punkZero).toMatchObject({
      method: 'erc721_approve',
      operator: `0x${OPERATOR}`,
      tokenId: 0n,
      classifiedBy: 'nft_catalog',
    });

    const ensId = (1n << 200n) + 123n;
    expect(classifyApprove(ensId, { to: ENS })).toEqual({
      kind: 'erc721',
      reason: 'nft_catalog',
    });
    const ens = decodeApprove(approveCall(OPERATOR, ensId.toString(16)), {
      to: ENS,
    })!;
    expect(ens.method).toBe('erc721_approve');
    if (ens.method !== 'erc721_approve') return;
    expect(ens.tokenId).toBe(ensId);
    expect(ens.classifiedBy).toBe('nft_catalog');
    expect(isUnlimitedErc20Approval(approveCall(OPERATOR, ensId.toString(16)))).toBe(
      true
    );
  });

  it('keeps a known ERC-20 token as ERC-20 even when the amount looks packed', () => {
    const packed = 18_000_047n;
    expect(looksLikeErc721TokenId(packed)).toBe(true);
    expect(classifyApprove(packed, { to: WETH })).toEqual({
      kind: 'erc20',
      reason: 'default',
    });
    const decoded = decodeApprove(approveCall(OPERATOR, packed.toString(16)), {
      to: WETH,
    })!;
    expect(decoded.method).toBe('erc20_approve');
  });

  it('treats an Art Blocks-style packed id as ERC-721 without a target', () => {
    expect(looksLikeErc721TokenId(18_000_047n)).toBe(true);
    expect(looksLikeErc721TokenId(1_000_000n)).toBe(false);
    expect(looksLikeErc721TokenId(1_500_000n)).toBe(false);
    expect(looksLikeErc721TokenId(42_000_100n)).toBe(true);
    expect(classifyApprove(18_000_047n, { to: UNKNOWN })).toEqual({
      kind: 'erc721',
      reason: 'token_id',
    });
    const decoded = decodeApprove(
      approveCall(OPERATOR, (18_000_047n).toString(16))
    )!;
    expect(decoded).toMatchObject({
      method: 'erc721_approve',
      operator: `0x${OPERATOR}`,
      tokenId: 18_000_047n,
      classifiedBy: 'token_id',
    });
  });

  it('still returns null for a non-approve selector after classification', () => {
    const transfer = `0xa9059cbb${'0'.repeat(128)}`;
    expect(decodeApprove(transfer, { to: BAYC })).toBeNull();
  });
});

