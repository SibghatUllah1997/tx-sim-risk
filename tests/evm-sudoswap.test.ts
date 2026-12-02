import { describe, expect, it } from 'vitest';
import {
  encodeFunctionData,
  parseAbi,
  toFunctionSelector,
  toFunctionSignature,
  type AbiFunction,
  type Hex,
} from 'viem';
import {
  MAX_SUDOSWAP_NFT_IDS,
  MAX_SUDOSWAP_SWAPS,
  SUDOSWAP_ROUTER,
  SUDOSWAP_SIGNATURES,
  decodeSudoswap,
  isSudoswapNamedAddress,
  sudoswapAcceptsZeroOutput,
  sudoswapDirection,
  type SudoswapVariant,
} from '../src/evm/sudoswap';

const PAIR_A: Hex = '0x1111111111111111111111111111111111111111';
const PAIR_B: Hex = '0x2222222222222222222222222222222222222222';
const ME: Hex = '0x3333333333333333333333333333333333333333';
const OTHER: Hex = '0x4444444444444444444444444444444444444444';
const ZERO: Hex = '0x0000000000000000000000000000000000000000';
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

function swapItem(address: Hex, nftIds: bigint[]) {
  return { pair: address, nftIds };
}

describe('sudoswap signatures', () => {
  it('give the same selector as the ABI text for every variant', () => {
    for (const item of ABI as readonly AbiFunction[]) {
      const variant = item.name as SudoswapVariant;
      const fromSignature = parseAbi([
        `function ${SUDOSWAP_SIGNATURES[variant]}`,
      ])[0] as AbiFunction;
      expect(toFunctionSelector(fromSignature)).toBe(toFunctionSelector(item));
    }
  });

  it('keeps the router address lowercase', () => {
    expect(SUDOSWAP_ROUTER).toBe(SUDOSWAP_ROUTER.toLowerCase());
  });
});

describe('decodeSudoswap', () => {
  it('decodes a buy of specific token ids', () => {
    const decoded = decodeSudoswap(
      encode('swapETHForSpecificNFTs', [
        [swapItem(PAIR_A, [1n, 2n]), swapItem(PAIR_B, [9n])],
        ME,
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(decoded.variant).toBe('swapETHForSpecificNFTs');
    expect(decoded.direction).toBe('buy');
    expect(decoded.signature).toBe(SUDOSWAP_SIGNATURES.swapETHForSpecificNFTs);
    expect(decoded.swaps.map((s) => s.pair)).toEqual([PAIR_A, PAIR_B]);
    expect(decoded.swaps[0].nftIds).toEqual([1n, 2n]);
    expect(decoded.ethRecipient).toBe(ME);
    expect(decoded.nftRecipient).toBe(OTHER);
    expect(decoded.tokenRecipient).toBeNull();
    expect(decoded.deadline).toBe(DEADLINE);
  });

  it('decodes a buy of any NFTs by count', () => {
    const decoded = decodeSudoswap(
      encode('swapETHForAnyNFTs', [
        [{ pair: PAIR_A, numItems: 3n }],
        ME,
        ME,
        DEADLINE,
      ])
    )!;
    expect(decoded.swaps[0].numItems).toBe(3n);
    expect(decoded.swaps[0].nftIds).toEqual([]);
  });

  it('decodes a sale with its whole-call minimum output', () => {
    const decoded = decodeSudoswap(
      encode('swapNFTsForToken', [
        [swapItem(PAIR_A, [5n])],
        1_000n,
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(decoded.direction).toBe('sell');
    expect(decoded.minOutput).toBe(1_000n);
    expect(decoded.tokenRecipient).toBe(OTHER);
    expect(decoded.nftRecipient).toBeNull();
  });

  it('decodes an ERC-20 buy with its input amount', () => {
    const decoded = decodeSudoswap(
      encode('swapERC20ForSpecificNFTs', [
        [swapItem(PAIR_A, [4n])],
        77n,
        ME,
        DEADLINE,
      ])
    )!;
    expect(decoded.direction).toBe('buy');
    expect(decoded.inputAmount).toBe(77n);
    expect(decoded.nftRecipient).toBe(ME);
  });

  it('keeps per-pair limits on the robust variants', () => {
    const buy = decodeSudoswap(
      encode('robustSwapETHForSpecificNFTs', [
        [{ swapInfo: swapItem(PAIR_A, [1n]), maxCost: 50n }],
        ME,
        ME,
        DEADLINE,
      ])
    )!;
    expect(buy.swaps[0].maxCost).toBe(50n);
    expect(buy.swaps[0].minOutput).toBeNull();
    const sell = decodeSudoswap(
      encode('robustSwapNFTsForToken', [
        [
          { swapInfo: swapItem(PAIR_A, [1n]), minOutput: 0n },
          { swapInfo: swapItem(PAIR_B, [2n]), minOutput: 8n },
        ],
        OTHER,
        DEADLINE,
      ])
    )!;
    expect(sell.direction).toBe('sell');
    expect(sell.swaps.map((s) => s.minOutput)).toEqual([0n, 8n]);
    expect(sell.minOutput).toBeNull();
    expect(sell.tokenRecipient).toBe(OTHER);
  });

  it('returns null for other calldata and short input', () => {
    expect(decodeSudoswap('0xa9059cbb')).toBeNull();
    expect(decodeSudoswap('0x1234')).toBeNull();
  });

  it('rejects non-hex input and truncated arguments', () => {
    expect(() => decodeSudoswap('nope')).toThrow(/Invalid hex/);
    const data = encode('swapNFTsForToken', [
      [swapItem(PAIR_A, [5n])],
      1n,
      OTHER,
      DEADLINE,
    ]);
    expect(() => decodeSudoswap(data.slice(0, 10))).toThrow(/Malformed arguments/);
  });

  it('enforces the swap and token id limits', () => {
    const many = Array.from({ length: MAX_SUDOSWAP_SWAPS + 1 }, () =>
      swapItem(PAIR_A, [1n])
    );
    expect(() =>
      decodeSudoswap(encode('swapNFTsForToken', [many, 1n, ME, DEADLINE]))
    ).toThrow(/limit is 64/);
    const ids = Array.from({ length: MAX_SUDOSWAP_NFT_IDS + 1 }, (_, i) => BigInt(i));
    expect(() =>
      decodeSudoswap(
        encode('swapNFTsForToken', [[swapItem(PAIR_A, ids)], 1n, ME, DEADLINE])
      )
    ).toThrow(/limit is 256/);
  });
});

describe('sudoswap helpers', () => {
  it('maps variants onto a direction', () => {
    expect(sudoswapDirection('swapNFTsForToken')).toBe('sell');
    expect(sudoswapDirection('robustSwapNFTsForToken')).toBe('sell');
    expect(sudoswapDirection('swapETHForAnyNFTs')).toBe('buy');
    expect(sudoswapDirection('swapERC20ForSpecificNFTs')).toBe('buy');
  });

  it('treats the zero address as unnamed', () => {
    expect(isSudoswapNamedAddress(ZERO)).toBe(false);
    expect(isSudoswapNamedAddress(ME)).toBe(true);
    expect(isSudoswapNamedAddress(null)).toBe(false);
  });

  it('spots a zero output floor only on sales', () => {
    const zeroSale = decodeSudoswap(
      encode('swapNFTsForToken', [[swapItem(PAIR_A, [1n])], 0n, ME, DEADLINE])
    )!;
    const floorSale = decodeSudoswap(
      encode('swapNFTsForToken', [[swapItem(PAIR_A, [1n])], 5n, ME, DEADLINE])
    )!;
    const robustZero = decodeSudoswap(
      encode('robustSwapNFTsForToken', [
        [{ swapInfo: swapItem(PAIR_A, [1n]), minOutput: 0n }],
        ME,
        DEADLINE,
      ])
    )!;
    const buy = decodeSudoswap(
      encode('swapERC20ForSpecificNFTs', [[swapItem(PAIR_A, [1n])], 0n, ME, DEADLINE])
    )!;
    expect(sudoswapAcceptsZeroOutput(zeroSale)).toBe(true);
    expect(sudoswapAcceptsZeroOutput(floorSale)).toBe(false);
    expect(sudoswapAcceptsZeroOutput(robustZero)).toBe(true);
    expect(sudoswapAcceptsZeroOutput(buy)).toBe(false);
  });
});
