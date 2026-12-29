import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import {
  MAX_UINT256,
  NO_EXPIRY_FLOOR,
  UNLIMITED_AMOUNT_FLOOR,
  generateJsonReport,
} from '../src';

const SPENDER = '0x7a250d5630b4cf539739df2c5dacb4c659f2488d';
const OWNER = '0x1111111111111111111111111111111111111111';
const TOKEN = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const MAX_UINT160 = (1n << 160n) - 1n;
const SOON = 1_800_000_000n;
const SIG = `0x${'11'.repeat(65)}` as Hex;

const ABI = parseAbi([
  'function approve(address spender, uint256 value)',
  'function increaseAllowance(address spender, uint256 addedValue)',
  'function multicall(bytes[] data)',
]);
const PERMIT_ABI = parseAbi([
  'function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)',
]);
const DAI_ABI = parseAbi([
  'function permit(address holder, address spender, uint256 nonce, uint256 expiry, bool allowed, uint8 v, bytes32 r, bytes32 s)',
]);
const PERMIT2_ABI = parseAbi([
  'function approve(address token, address spender, uint160 amount, uint48 expiration)',
]);
const PERMIT2_SIGNED_ABI = parseAbi([
  'struct TokenPermissions { address token; uint256 amount; }',
  'struct PermitTransferFrom { TokenPermissions permitted; uint256 nonce; uint256 deadline; }',
  'struct SignatureTransferDetails { address to; uint256 requestedAmount; }',
  'function permitTransferFrom(PermitTransferFrom permit, SignatureTransferDetails transferDetails, address owner, bytes signature)',
]);
const WORD = `0x${'22'.repeat(32)}` as Hex;

function risksOf(data: string): string[] {
  const report = generateJsonReport(data);
  if (!report) throw new Error('not decoded');
  return report.risks;
}

const approve = (amount: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'approve', args: [SPENDER, amount] });
const increase = (amount: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'increaseAllowance', args: [SPENDER, amount] });
const permit = (value: bigint, deadline: bigint): Hex =>
  encodeFunctionData({
    abi: PERMIT_ABI,
    functionName: 'permit',
    args: [OWNER, SPENDER, value, deadline, 27, WORD, WORD],
  });
const daiPermit = (expiry: bigint): Hex =>
  encodeFunctionData({
    abi: DAI_ABI,
    functionName: 'permit',
    args: [OWNER, SPENDER, 0n, expiry, true, 27, WORD, WORD],
  });
const permit2 = (amount: bigint, expiration: number): Hex =>
  encodeFunctionData({
    abi: PERMIT2_ABI,
    functionName: 'approve',
    args: [TOKEN, SPENDER, amount, expiration],
  });
const permit2Transfer = (permitted: bigint, requested: bigint): Hex =>
  encodeFunctionData({
    abi: PERMIT2_SIGNED_ABI,
    functionName: 'permitTransferFrom',
    args: [
      { permitted: { token: TOKEN, amount: permitted }, nonce: 1n, deadline: SOON },
      { to: SPENDER, requestedAmount: requested },
      OWNER,
      SIG,
    ],
  });

describe('allowances just under the maximum', () => {
  it.each([
    ['max', MAX_UINT256],
    ['max - 1', MAX_UINT256 - 1n],
    ['2^255', 1n << 255n],
    ['uint160 max', MAX_UINT160],
    ['the threshold itself', UNLIMITED_AMOUNT_FLOOR],
  ])('approve(%s) is unlimited', (_name, amount) => {
    expect(risksOf(approve(amount))).toContain('unlimited_approval');
  });

  it('leaves amounts a real token could have alone', () => {
    // A quadrillion tokens with 18 decimals, and the uint96 maximum.
    for (const amount of [10n ** 33n, (1n << 96n) - 1n, UNLIMITED_AMOUNT_FLOOR - 1n]) {
      expect(risksOf(approve(amount))).toEqual([]);
    }
  });

  it('covers increaseAllowance, which had no amount check', () => {
    expect(risksOf(increase(MAX_UINT256))).toEqual(['unlimited_approval']);
    expect(risksOf(increase(MAX_UINT256 - 1n))).toEqual(['unlimited_approval']);
    expect(risksOf(increase(1_000n))).toEqual([]);
  });

  it('covers EIP-2612 permits', () => {
    expect(risksOf(permit(MAX_UINT256 - 1n, SOON))).toEqual(['unlimited_permit']);
    expect(risksOf(permit(1_000n, SOON))).toEqual([]);
  });

  it('covers Permit2 approvals and transfers', () => {
    expect(risksOf(permit2(MAX_UINT160 - 1n, Number(SOON)))).toEqual(['unlimited_approval']);
    expect(risksOf(permit2(1_000n, Number(SOON)))).toEqual([]);
    expect(risksOf(permit2Transfer(MAX_UINT256 - 1n, 1_000n))).toEqual(['unlimited_permit']);
    expect(risksOf(permit2Transfer(2_000n, 1_000n))).toEqual([]);
  });

  it('is found inside a batch as well', () => {
    const batch = encodeFunctionData({
      abi: ABI,
      functionName: 'multicall',
      args: [[approve(MAX_UINT256 - 1n)]],
    });
    expect(risksOf(batch)).toContain('unlimited_approval');
  });
});

describe('deadlines that never really arrive', () => {
  it('flags a Permit2 expiration centuries away', () => {
    const almostMax = 2 ** 48 - 2;
    expect(risksOf(permit2(1_000n, almostMax))).toEqual(['permit2_no_expiry']);
    expect(risksOf(permit2(1_000n, Number(NO_EXPIRY_FLOOR)))).toEqual(['permit2_no_expiry']);
    expect(risksOf(permit2(1_000n, Number(NO_EXPIRY_FLOOR) - 1))).toEqual([]);
  });

  it('flags a deadline given in milliseconds', () => {
    expect(risksOf(permit2(1_000n, Number(SOON) * 1000))).toEqual(['permit2_no_expiry']);
  });

  it('marks far-off permit deadlines in the payload', () => {
    const noExpiry = (data: string): unknown =>
      (generateJsonReport(data)?.payload as { hasNoExpiry: boolean }).hasNoExpiry;
    expect(noExpiry(permit(1n, MAX_UINT256 - 1n))).toBe(true);
    expect(noExpiry(permit(1n, SOON))).toBe(false);
    expect(noExpiry(daiPermit(0n))).toBe(true);
    expect(noExpiry(daiPermit(MAX_UINT256))).toBe(true);
    expect(noExpiry(daiPermit(SOON))).toBe(false);
  });
});
