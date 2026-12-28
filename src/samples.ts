import {
  encodeAbiParameters,
  encodeFunctionData,
  parseAbi,
  parseAbiParameters,
  type Abi,
} from 'viem';
import { createAddressKindMap } from './evm/addressKind';
import { generateJsonReport, type JsonReport, type ReportOptions } from './report';

function pad32(hexNoPrefix: string): string {
  return hexNoPrefix.padStart(64, '0');
}

function addressWord(addressNo0x: string): string {
  return pad32(`000000000000000000000000${addressNo0x.toLowerCase()}`);
}

function encodeApprove(spenderNo0x: string, amountHex: string): string {
  return `0x095ea7b3${addressWord(spenderNo0x)}${pad32(amountHex)}`;
}

function encodeTransfer(toNo0x: string, amountHex: string): string {
  return `0xa9059cbb${addressWord(toNo0x)}${pad32(amountHex)}`;
}

function encodeIncreaseAllowance(
  spenderNo0x: string,
  amountHex: string
): string {
  return `0x39509351${addressWord(spenderNo0x)}${pad32(amountHex)}`;
}

function encodeDecreaseAllowance(
  spenderNo0x: string,
  amountHex: string
): string {
  return `0xa457c2d7${addressWord(spenderNo0x)}${pad32(amountHex)}`;
}

function encodeSetApprovalForAll(
  operatorNo0x: string,
  approved: boolean
): string {
  return `0xa22cb465${addressWord(operatorNo0x)}${pad32(approved ? '1' : '0')}`;
}

const UNISWAP_V2_ROUTER = '7a250d5630b4cf539739df2c5dacb4c659f2488d';
const PHISHING_DRAINER = 'bad0000000000000000000000000000000000001';
const EOA_SPENDER = '1111111111111111111111111111111111111111';
const RECIPIENT = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

const TRANSFER_FROM_ABI = parseAbi([
  'function transferFrom(address from, address to, uint256 value)',
]);
const SAFE_EXEC_ABI = parseAbi([
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
]);
const UNIVERSAL_ROUTER_ABI = parseAbi([
  'function execute(bytes commands, bytes[] inputs)',
]);
const COW_SETTLE_ABI = parseAbi([
  'function settle(address[] tokens, uint256[] clearingPrices, (uint256 sellTokenIndex, uint256 buyTokenIndex, address receiver, uint256 sellAmount, uint256 buyAmount, uint32 validTo, bytes32 appData, uint256 feeAmount, uint256 flags, uint256 executedAmount, bytes signature)[] trades, (address target, uint256 value, bytes callData)[][3] interactions)',
]);
const ONEINCH_SWAP_ABI = parseAbi([
  'function swap(address executor, (address srcToken, address dstToken, address srcReceiver, address dstReceiver, uint256 amount, uint256 minReturnAmount, uint256 flags) desc, bytes permit, bytes data)',
]);
const ZEROEX_TRANSFORM_ABI = parseAbi([
  'function transformERC20(address inputToken, address outputToken, uint256 inputTokenAmount, uint256 minOutputTokenAmount, (uint32 deploymentNonce, bytes data)[] transformations)',
]);
const UNISWAP_V2_SWAP_ABI = parseAbi([
  'function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
]);
const UNISWAP_V3_SWAP_ABI = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
]);
const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2' as const;
const USDC = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' as const;
const SEAPORT_FULFILL_SIG: string =
  'function fulfillAdvancedOrder(((address offerer, address zone, (uint8 itemType, address token, uint256 identifierOrCriteria, uint256 startAmount, uint256 endAmount)[] offer, (uint8 itemType, address token, uint256 identifierOrCriteria, uint256 startAmount, uint256 endAmount, address recipient)[] consideration, uint8 orderType, uint256 startTime, uint256 endTime, bytes32 zoneHash, uint256 salt, bytes32 conduitKey, uint256 totalOriginalConsiderationItems) parameters, uint120 numerator, uint120 denominator, bytes signature, bytes extraData) advancedOrder, (uint256 orderIndex, uint8 side, uint256 index, uint256 identifier, bytes32[] criteriaProof)[] criteriaResolvers, bytes32 fulfillerConduitKey, address recipient)';
const SEAPORT_FULFILL_ABI = parseAbi([SEAPORT_FULFILL_SIG]) as Abi;
const TOKEN_OUT = `0x${'dd'.repeat(20)}` as const;
const TOKEN = `0x${'cc'.repeat(20)}` as const;
const ZERO = `0x${'0'.repeat(40)}` as const;
const SAFE_SIG = `0x${'ab'.repeat(65)}` as const;

/**
 * One published sample: hex calldata plus the title/summary shown on the
 * static report gallery. Ids are URL-safe filenames without `.html`.
 */
export type SampleSpec = {
  id: string;
  title: string;
  summary: string;
  input: string;
  options?: ReportOptions;
};

const EOA_KIND_MAP = createAddressKindMap([], [`0x${EOA_SPENDER}`]);

/**
 * Canonical set of decoded calls used to publish sample HTML reports.
 * Keep ids stable: they become public URLs on the report gallery.
 */
export const SAMPLE_SPECS: readonly SampleSpec[] = Object.freeze([
  Object.freeze({
    id: 'unlimited-approval',
    title: 'Unlimited ERC-20 approval',
    summary:
      'approve() with the maximum uint256 amount to a known router contract.',
    input: encodeApprove(UNISWAP_V2_ROUTER, 'f'.repeat(64)),
  }),
  Object.freeze({
    id: 'limited-approval',
    title: 'Limited ERC-20 approval',
    summary: 'approve() for a small finite amount to a known router contract.',
    input: encodeApprove(UNISWAP_V2_ROUTER, '64'),
  }),
  Object.freeze({
    id: 'burn-transfer',
    title: 'Transfer to the zero address',
    summary: 'transfer() that permanently removes tokens from circulation.',
    input: encodeTransfer('0'.repeat(40), '0a'),
  }),
  Object.freeze({
    id: 'plain-transfer',
    title: 'Ordinary ERC-20 transfer',
    summary: 'transfer() to a regular recipient with no extra risk flags.',
    input: encodeTransfer(RECIPIENT, 'ff'),
  }),
  Object.freeze({
    id: 'increase-allowance',
    title: 'Increase ERC-20 allowance',
    summary: 'increaseAllowance() raising a router spend limit by 42 tokens.',
    input: encodeIncreaseAllowance(UNISWAP_V2_ROUTER, '2a'),
  }),
  Object.freeze({
    id: 'decrease-allowance',
    title: 'Decrease ERC-20 allowance',
    summary: 'decreaseAllowance() lowering a router spend limit by 7 tokens.',
    input: encodeDecreaseAllowance(UNISWAP_V2_ROUTER, '07'),
  }),
  Object.freeze({
    id: 'nft-approve-all',
    title: 'NFT setApprovalForAll grant',
    summary:
      'Operator grant that applies to every ERC-721 and ERC-1155 token in the collection.',
    input: encodeSetApprovalForAll(UNISWAP_V2_ROUTER, true),
  }),
  Object.freeze({
    id: 'nft-revoke-all',
    title: 'NFT setApprovalForAll revoke',
    summary: 'Operator revocation; no approve-all risk is raised.',
    input: encodeSetApprovalForAll(UNISWAP_V2_ROUTER, false),
  }),
  Object.freeze({
    id: 'phishing-approval',
    title: 'Approval to a known phishing spender',
    summary:
      'Finite approve() whose spender matches the built-in phishing seed list.',
    input: encodeApprove(PHISHING_DRAINER, '64'),
  }),
  Object.freeze({
    id: 'approval-to-eoa',
    title: 'Approval to an externally owned account',
    summary:
      'Finite approve() whose spender is classified as an EOA rather than a contract.',
    input: encodeApprove(EOA_SPENDER, '64'),
    options: Object.freeze({ addressKinds: EOA_KIND_MAP }),
  }),
  Object.freeze({
    id: 'transfer-from',
    title: 'ERC-20 transferFrom via ABI decode',
    summary:
      'A transferFrom call that has no dedicated risk rule and is reported as abi_call.',
    input: encodeFunctionData({
      abi: TRANSFER_FROM_ABI,
      functionName: 'transferFrom',
      args: [`0x${RECIPIENT}`, `0x${EOA_SPENDER}`, 500n],
    }),
  }),
  Object.freeze({
    id: 'safe-hidden-approve',
    title: 'Unlimited approve hidden in a Safe transaction',
    summary:
      'Gnosis Safe execTransaction whose inner calldata is an unlimited ERC-20 approve.',
    input: encodeFunctionData({
      abi: SAFE_EXEC_ABI,
      functionName: 'execTransaction',
      args: [
        TOKEN,
        0n,
        encodeApprove(UNISWAP_V2_ROUTER, 'f'.repeat(64)) as `0x${string}`,
        0,
        0n,
        0n,
        0n,
        ZERO,
        ZERO,
        SAFE_SIG,
      ],
    }),
  }),
  Object.freeze({
    id: 'universal-router-hidden-permit',
    title: 'Unlimited Permit2 grant hidden in a Universal Router plan',
    summary:
      'Uniswap Universal Router execute whose first command is a Permit2 permit for type(uint160).max.',
    input: encodeFunctionData({
      abi: UNIVERSAL_ROUTER_ABI,
      functionName: 'execute',
      args: [
        '0x0a',
        [
          encodeAbiParameters(
            parseAbiParameters(
              '((address token, uint160 amount, uint48 expiration, uint48 nonce) details, address spender, uint256 sigDeadline) permitSingle, bytes signature'
            ),
            [
              {
                details: {
                  token: TOKEN,
                  amount: (1n << 160n) - 1n,
                  expiration: 1_900_000_000,
                  nonce: 1,
                },
                spender: `0x${UNISWAP_V2_ROUTER}` as `0x${string}`,
                sigDeadline: 1_900_000_000n,
              },
              SAFE_SIG,
            ]
          ),
        ],
      ],
    }),
  }),
  Object.freeze({
    id: 'cowswap-hidden-approve',
    title: 'Unlimited approve hidden in a CowSwap settlement',
    summary:
      'Cow Protocol GPv2Settlement settle whose first interaction is an unlimited ERC-20 approve.',
    input: encodeFunctionData({
      abi: COW_SETTLE_ABI,
      functionName: 'settle',
      args: [
        [TOKEN, TOKEN_OUT],
        [1n, 2n],
        [
          {
            sellTokenIndex: 0n,
            buyTokenIndex: 1n,
            receiver: `0x${RECIPIENT}` as `0x${string}`,
            sellAmount: 10n,
            buyAmount: 9n,
            validTo: 1_900_000_000,
            appData: `0x${'11'.repeat(32)}` as `0x${string}`,
            feeAmount: 1n,
            flags: 0n,
            executedAmount: 0n,
            signature: '0xabcd',
          },
        ],
        [
          [
            {
              target: TOKEN,
              value: 0n,
              callData: encodeApprove(UNISWAP_V2_ROUTER, 'f'.repeat(64)) as `0x${string}`,
            },
          ],
          [],
          [],
        ],
      ],
    }),
  }),
  Object.freeze({
    id: 'oneinch-hidden-approve',
    title: 'Unlimited approve hidden in a 1inch Aggregation Router swap',
    summary:
      '1inch Aggregation Router swap whose executor calldata is an unlimited ERC-20 approve.',
    input: encodeFunctionData({
      abi: ONEINCH_SWAP_ABI,
      functionName: 'swap',
      args: [
        `0x${'11'.repeat(20)}` as `0x${string}`,
        {
          srcToken: TOKEN,
          dstToken: TOKEN_OUT,
          srcReceiver: `0x${'22'.repeat(20)}` as `0x${string}`,
          dstReceiver: `0x${RECIPIENT}` as `0x${string}`,
          amount: 10n,
          minReturnAmount: 9n,
          flags: 0n,
        },
        '0x',
        encodeApprove(UNISWAP_V2_ROUTER, 'f'.repeat(64)) as `0x${string}`,
      ],
    }),
  }),
  Object.freeze({
    id: 'zeroex-hidden-approve',
    title: 'Unlimited approve hidden in a 0x Exchange Proxy transform',
    summary:
      '0x Exchange Proxy transformERC20 whose first transformer data is an unlimited ERC-20 approve.',
    input: encodeFunctionData({
      abi: ZEROEX_TRANSFORM_ABI,
      functionName: 'transformERC20',
      args: [
        TOKEN,
        TOKEN_OUT,
        10n,
        9n,
        [
          {
            deploymentNonce: 3,
            data: encodeApprove(UNISWAP_V2_ROUTER, 'f'.repeat(64)) as `0x${string}`,
          },
        ],
      ],
    }),
  }),
  Object.freeze({
    id: 'uniswap-v2-exact-tokens',
    title: 'Uniswap V2 exact-in token swap',
    summary:
      'swapExactTokensForTokens of 10 USDC for at least 9 WETH to a regular recipient.',
    input: encodeFunctionData({
      abi: UNISWAP_V2_SWAP_ABI,
      functionName: 'swapExactTokensForTokens',
      args: [
        10n,
        9n,
        [USDC, WETH],
        `0x${RECIPIENT}` as `0x${string}`,
        1_900_000_000n,
      ],
    }),
  }),
  Object.freeze({
    id: 'uniswap-v3-exact-input-single',
    title: 'Uniswap V3 exact-in single-pool swap',
    summary:
      'SwapRouter exactInputSingle of 10 USDC for at least 9 WETH to a regular recipient.',
    input: encodeFunctionData({
      abi: UNISWAP_V3_SWAP_ABI,
      functionName: 'exactInputSingle',
      args: [
        {
          tokenIn: USDC,
          tokenOut: WETH,
          fee: 3000,
          recipient: `0x${RECIPIENT}` as `0x${string}`,
          deadline: 1_900_000_000n,
          amountIn: 10n,
          amountOutMinimum: 9n,
          sqrtPriceLimitX96: 0n,
        },
      ],
    }),
  }),
  Object.freeze({
    id: 'seaport-hidden-approve',
    title: 'Unlimited approve hidden in a Seaport advanced order',
    summary:
      'Seaport fulfillAdvancedOrder whose extraData is an unlimited ERC-20 approve.',
    input: encodeFunctionData({
      abi: SEAPORT_FULFILL_ABI,
      functionName: 'fulfillAdvancedOrder',
      args: [
        {
          parameters: {
            offerer: `0x${'11'.repeat(20)}` as `0x${string}`,
            zone: `0x${'22'.repeat(20)}` as `0x${string}`,
            offer: [
              {
                itemType: 2,
                token: TOKEN_OUT,
                identifierOrCriteria: 7n,
                startAmount: 1n,
                endAmount: 1n,
              },
            ],
            consideration: [
              {
                itemType: 0,
                token: ZERO,
                identifierOrCriteria: 0n,
                startAmount: 10n,
                endAmount: 10n,
                recipient: `0x${RECIPIENT}` as `0x${string}`,
              },
            ],
            orderType: 0,
            startTime: 1_700_000_000n,
            endTime: 1_900_000_000n,
            zoneHash: `0x${'ab'.repeat(32)}` as `0x${string}`,
            salt: 9n,
            conduitKey: `0x${'cd'.repeat(32)}` as `0x${string}`,
            totalOriginalConsiderationItems: 1n,
          },
          numerator: 1n,
          denominator: 1n,
          signature: `0x${'11'.repeat(65)}` as `0x${string}`,
          extraData: encodeApprove(UNISWAP_V2_ROUTER, 'f'.repeat(64)) as `0x${string}`,
        },
        [],
        `0x${'cd'.repeat(32)}` as `0x${string}`,
        `0x${RECIPIENT}` as `0x${string}`,
      ],
    }),
  }),
]);

const SAMPLE_BY_ID: ReadonlyMap<string, SampleSpec> = new Map(
  SAMPLE_SPECS.map((spec) => [spec.id, spec])
);

/** Look up a sample by its stable id, or return undefined. */
export function sampleById(id: string): SampleSpec | undefined {
  return SAMPLE_BY_ID.get(id);
}

/**
 * Decode a sample into a JSON report. Throws if the catalog entry no
 * longer round-trips through the decoder — that is a catalog bug.
 */
export function reportForSample(spec: SampleSpec): JsonReport {
  const report = generateJsonReport(spec.input, spec.options);
  if (!report) {
    throw new Error(`Sample "${spec.id}" did not decode to a supported call`);
  }
  return report;
}
