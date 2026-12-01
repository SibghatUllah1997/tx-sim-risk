import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi, type Hex } from 'viem';
import {
  BLUR_EXCHANGE,
  BLUR_SIGNATURES,
  MAX_BLUR_FEES,
  blurSideKind,
  blurSignatureVersionKind,
  decodeBlur,
  isBlurNamedAddress,
} from '../src/evm/blur';

const TRADER: Hex = '0x1111111111111111111111111111111111111111';
const BUYER: Hex = '0x2222222222222222222222222222222222222222';
const COLLECTION: Hex = '0xdddddddddddddddddddddddddddddddddddddddd';
const POLICY: Hex = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const PAYMENT: Hex = '0xcccccccccccccccccccccccccccccccccccccccc';
const FEE_TO: Hex = '0x4444444444444444444444444444444444444444';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';
const WORD: Hex = `0x${'ab'.repeat(32)}`;

const BLUR_ABI = parseAbi([
  'function execute(((address trader, uint8 side, address matchingPolicy, address collection, uint256 tokenId, uint256 amount, address paymentToken, uint256 price, uint256 listingTime, uint256 expirationTime, (uint16 rate, address recipient)[] fees, uint256 salt, bytes extraParams) order, uint8 v, bytes32 r, bytes32 s, bytes extraSignature, uint8 signatureVersion, uint256 blockNumber) sell, ((address trader, uint8 side, address matchingPolicy, address collection, uint256 tokenId, uint256 amount, address paymentToken, uint256 price, uint256 listingTime, uint256 expirationTime, (uint16 rate, address recipient)[] fees, uint256 salt, bytes extraParams) order, uint8 v, bytes32 r, bytes32 s, bytes extraSignature, uint8 signatureVersion, uint256 blockNumber) buy)',
]);

function order(overrides: Record<string, unknown> = {}) {
  return {
    trader: TRADER,
    side: 1,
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
  overrides: { order?: Record<string, unknown>; extraSignature?: Hex } = {}
) {
  const baseOrder = role === 'sell' ? order() : order({ trader: BUYER, side: 0 });
  return {
    order: { ...baseOrder, ...(overrides.order ?? {}) },
    v: 27,
    r: WORD,
    s: WORD,
    extraSignature: overrides.extraSignature ?? ('0x' as Hex),
    signatureVersion: 0,
    blockNumber: 19_000_000n,
  };
}

function encodeExecute(
  sell = input('sell'),
  buy = input('buy')
): Hex {
  return encodeFunctionData({
    abi: BLUR_ABI,
    functionName: 'execute',
    args: [sell, buy],
  });
}

describe('decodeBlur', () => {
  it('decodes execute into sell and buy inputs', () => {
    const decoded = decodeBlur(encodeExecute());
    expect(decoded).not.toBeNull();
    expect(decoded!.variant).toBe('execute');
    expect(decoded!.signature).toBe(BLUR_SIGNATURES.execute);
    expect(decoded!.sell.order.trader).toBe(TRADER);
    expect(decoded!.sell.order.sideKind).toBe('sell');
    expect(decoded!.buy.order.trader).toBe(BUYER);
    expect(decoded!.buy.order.sideKind).toBe('buy');
    expect(decoded!.sell.order.collection).toBe(COLLECTION);
    expect(decoded!.sell.order.price).toBe(10n);
    expect(decoded!.sell.order.fees).toEqual([{ rate: 50, recipient: FEE_TO }]);
    expect(decoded!.sell.signatureVersionKind).toBe('single');
    expect(decoded!.buy.blockNumber).toBe(19_000_000n);
  });

  it('returns null for an unknown selector', () => {
    expect(decodeBlur('0x12345678')).toBeNull();
    expect(decodeBlur('0x')).toBeNull();
  });

  it('throws on invalid hex', () => {
    expect(() => decodeBlur('zz')).toThrow(/Invalid hex data/);
  });

  it('throws on a matching selector with truncated arguments', () => {
    const data = encodeExecute();
    expect(() => decodeBlur(data.slice(0, 10))).toThrow(/Malformed arguments/);
  });

  it('throws when a fee list exceeds the limit', () => {
    const fees = Array.from({ length: MAX_BLUR_FEES + 1 }, (_, i) => ({
      rate: 1,
      recipient: FEE_TO,
    }));
    expect(() => decodeBlur(encodeExecute(input('sell', { order: { fees } })))).toThrow(
      /limit is 32/
    );
  });

  it('keeps an unknown side or signature version as unknown', () => {
    const decoded = decodeBlur(
      encodeExecute(
        input('sell', { order: { side: 9 } }),
        {
          ...input('buy'),
          signatureVersion: 9,
        }
      )
    );
    expect(decoded!.sell.order.sideKind).toBe('unknown');
    expect(decoded!.buy.signatureVersionKind).toBe('unknown');
  });

  it('preserves extraParams and extraSignature bytes', () => {
    const params = '0xabcdef' as Hex;
    const sig = '0x11' as Hex;
    const decoded = decodeBlur(
      encodeExecute(input('sell', { order: { extraParams: params } }), {
        ...input('buy'),
        extraSignature: sig,
      })
    );
    expect(decoded!.sell.order.extraParams).toBe(params);
    expect(decoded!.buy.extraSignature).toBe(sig);
  });
});

describe('blur helpers', () => {
  it('maps documented side and signature version bytes', () => {
    expect(blurSideKind(0)).toBe('buy');
    expect(blurSideKind(1)).toBe('sell');
    expect(blurSideKind(2)).toBe('unknown');
    expect(blurSignatureVersionKind(0)).toBe('single');
    expect(blurSignatureVersionKind(1)).toBe('bulk');
    expect(blurSignatureVersionKind(4)).toBe('unknown');
  });

  it('treats the zero address as unnamed', () => {
    expect(isBlurNamedAddress(ZERO)).toBe(false);
    expect(isBlurNamedAddress(TRADER)).toBe(true);
    expect(isBlurNamedAddress(undefined)).toBe(false);
    expect(BLUR_EXCHANGE).toBe('0x000000000000ad05ccc4f10045630fb830b95127');
  });
});
