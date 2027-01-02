import {
  concat,
  encodeAbiParameters,
  encodeFunctionData,
  encodePacked,
  parseAbi,
  parseAbiParameters,
  serializeTransaction,
  size,
  type Abi,
  type Hex,
} from 'viem';
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  createApproveInstruction,
  createCloseAccountInstruction,
  AuthorityType,
  createAssociatedTokenAccountIdempotentInstruction,
  createSetAuthorityInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { DATASET_VERSION, type Dataset, type DatasetCase } from './dataset';
import { SEED_DRAINER_PROGRAM_ID } from './solana/programs';

// Addresses are illustrative. The router matches the allow list in
// examples/risk-lists.json and the drainer matches the built-in phishing seed.
const ROUTER = '7a250d5630b4cf539739df2c5dacb4c659f2488d';
const BAYC: Hex = '0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d';
const PHISHING_DRAINER = 'bad0000000000000000000000000000000000001';
const BLOCKED = 'badc0ffee0000000000000000000000000000001';
const RECIPIENT = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const SENDER = '0x1111111111111111111111111111111111111111';
const MAX_UINT = 'f'.repeat(64);
const TX_TARGET: Hex = `0x${'cc'.repeat(20)}`;

const FAR_FUTURE = '281474976710655';
const PERMIT2 = '0x000000000022d473030f116ddee9f6b43ac78ba3';
const SEAPORT_16 = '0x0000000000000068f116a894984e2db1123eb395';
const NFT = `0x${'ee'.repeat(20)}`;

/** A `Name(type field,...)` line as an EIP-712 types entry. */
function typedStruct(definition: string): [string, { type: string; name: string }[]] {
  const [name, fields] = definition.slice(0, -1).split('(') as [string, string];
  return [
    name,
    fields.split(',').map((field) => {
      const [type, key] = field.split(' ') as [string, string];
      return { type, name: key };
    }),
  ];
}

/** The JSON a dapp passes to `eth_signTypedData_v4`. */
function typedData(
  definitions: readonly string[],
  domain: Record<string, unknown>,
  message: Record<string, unknown>
): string {
  const structs = definitions.map(typedStruct);
  return JSON.stringify({
    types: Object.fromEntries(structs),
    primaryType: structs[0]![0],
    domain,
    message,
  });
}

/** What the owners of a Safe sign for one call to a token. */
const signedSafeTx = (data: Hex) =>
  typedData(
    [
      'SafeTx(address to,uint256 value,bytes data,uint8 operation,uint256 safeTxGas,uint256 baseGas,uint256 gasPrice,address gasToken,address refundReceiver,uint256 nonce)',
    ],
    { chainId: 1, verifyingContract: `0x${'5a'.repeat(20)}` },
    {
      to: TX_TARGET,
      value: '0',
      data,
      operation: 0,
      safeTxGas: '0',
      baseGas: '0',
      gasPrice: '0',
      gasToken: `0x${'0'.repeat(40)}`,
      refundReceiver: `0x${'0'.repeat(40)}`,
      nonce: '12',
    }
  );

/** An EIP-3009 payment of 2.5 USDC that anyone may submit. */
const signedTransfer = (to: string) =>
  typedData(
    [
      'TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)',
    ],
    {
      name: 'USD Coin',
      version: '2',
      chainId: 1,
      verifyingContract: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    },
    {
      from: SENDER,
      to: `0x${to}`,
      value: '2500000',
      validAfter: '0',
      validBefore: PERMIT_DEADLINE.toString(),
      nonce: `0x${'07'.repeat(32)}`,
    }
  );

const signedPermit2 = (spender: string, amount: string, expiration: string) =>
  typedData(
    [
      'PermitSingle(PermitDetails details,address spender,uint256 sigDeadline)',
      'PermitDetails(address token,uint160 amount,uint48 expiration,uint48 nonce)',
    ],
    { name: 'Permit2', chainId: 1, verifyingContract: PERMIT2 },
    {
      details: { token: TX_TARGET, amount, expiration, nonce: '0' },
      spender: `0x${spender}`,
      sigDeadline: PERMIT_DEADLINE.toString(),
    }
  );

/** One NFT for `price` wei to the offerer. */
const signedListing = (price: string) =>
  typedData(
    [
      'OrderComponents(address offerer,address zone,OfferItem[] offer,ConsiderationItem[] consideration,uint8 orderType,uint256 startTime,uint256 endTime,bytes32 zoneHash,uint256 salt,bytes32 conduitKey,uint256 counter)',
      'OfferItem(uint8 itemType,address token,uint256 identifierOrCriteria,uint256 startAmount,uint256 endAmount)',
      'ConsiderationItem(uint8 itemType,address token,uint256 identifierOrCriteria,uint256 startAmount,uint256 endAmount,address recipient)',
    ],
    { name: 'Seaport', version: '1.6', chainId: 1, verifyingContract: SEAPORT_16 },
    {
      offerer: SENDER,
      zone: `0x${'0'.repeat(40)}`,
      offer: [
        { itemType: 2, token: NFT, identifierOrCriteria: '7', startAmount: '1', endAmount: '1' },
      ],
      consideration: [
        {
          itemType: 0,
          token: `0x${'0'.repeat(40)}`,
          identifierOrCriteria: '0',
          startAmount: price,
          endAmount: price,
          recipient: SENDER,
        },
      ],
      orderType: 0,
      startTime: '1767000000',
      endTime: PERMIT_DEADLINE.toString(),
      zoneHash: `0x${'0'.repeat(64)}`,
      salt: '1',
      conduitKey: `0x${'0'.repeat(64)}`,
      counter: '0',
    }
  );

/** Allow/block list used by config cases, relative to examples/dataset/. */
const RISK_LISTS = '../risk-lists.json';

function word(hexNoPrefix: string): string {
  return hexNoPrefix.padStart(64, '0');
}

function selectorCall(selector: string, address: string, value: string): Hex {
  return `0x${selector}${word(address.toLowerCase())}${word(value)}`;
}

const approve = (spender: string, amount: string) =>
  selectorCall('095ea7b3', spender, amount);
const transfer = (to: string, amount: string) =>
  selectorCall('a9059cbb', to, amount);
const increaseAllowance = (spender: string, amount: string) =>
  selectorCall('39509351', spender, amount);
const decreaseAllowance = (spender: string, amount: string) =>
  selectorCall('a457c2d7', spender, amount);
const setApprovalForAll = (operator: string, approved: boolean) =>
  selectorCall('a22cb465', operator, approved ? '1' : '0');

const PERMIT_SIG_R: Hex = `0x${'ab'.repeat(32)}`;
const PERMIT_SIG_S: Hex = `0x${'cd'.repeat(32)}`;
const PERMIT_DEADLINE = 1_900_000_000n;

const EIP2612_PERMIT_ABI = parseAbi([
  'function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)',
]);
const DAI_PERMIT_ABI = parseAbi([
  'function permit(address holder, address spender, uint256 nonce, uint256 expiry, bool allowed, uint8 v, bytes32 r, bytes32 s)',
]);

/** EIP-2612 permit with a placeholder signature (never valid on-chain). */
function eip2612Permit(spender: string, value: bigint): Hex {
  return encodeFunctionData({
    abi: EIP2612_PERMIT_ABI,
    functionName: 'permit',
    args: [SENDER, `0x${spender}`, value, PERMIT_DEADLINE, 27, PERMIT_SIG_R, PERMIT_SIG_S],
  });
}

/** DAI-style permit with a placeholder signature (never valid on-chain). */
function daiPermit(spender: string, allowed: boolean): Hex {
  return encodeFunctionData({
    abi: DAI_PERMIT_ABI,
    functionName: 'permit',
    args: [SENDER, `0x${spender}`, 0n, 0n, allowed, 28, PERMIT_SIG_R, PERMIT_SIG_S],
  });
}

const TOKEN: Hex = `0x${'cc'.repeat(20)}`;
const MAX_UINT160 = (1n << 160n) - 1n;
const MAX_UINT48 = (1n << 48n) - 1n;
const PERMIT2_SIG: Hex = `0x${'ab'.repeat(65)}`;
const PERMIT2_EXPIRY = 1_900_000_000n;

const PERMIT2_APPROVE_ABI = parseAbi([
  'function approve(address token, address spender, uint160 amount, uint48 expiration)',
]);
const PERMIT2_PERMIT_ABI = parseAbi([
  'function permit(address owner, ((address token, uint160 amount, uint48 expiration, uint48 nonce) details, address spender, uint256 sigDeadline) permitSingle, bytes signature)',
]);
const PERMIT2_TRANSFER_ABI = parseAbi([
  'function permitTransferFrom(((address token, uint256 amount) permitted, uint256 nonce, uint256 deadline) permit, (address to, uint256 requestedAmount) transferDetails, address owner, bytes signature)',
]);

function permit2Approve(spender: string, amount: bigint, expiration: bigint): Hex {
  return encodeFunctionData({
    abi: PERMIT2_APPROVE_ABI,
    functionName: 'approve',
    args: [TOKEN, `0x${spender}`, amount, Number(expiration)],
  });
}

function permit2Permit(spender: string, amount: bigint, expiration: bigint): Hex {
  return encodeFunctionData({
    abi: PERMIT2_PERMIT_ABI,
    functionName: 'permit',
    args: [
      SENDER,
      {
        details: { token: TOKEN, amount, expiration: Number(expiration), nonce: 1 },
        spender: `0x${spender}`,
        sigDeadline: PERMIT2_EXPIRY,
      },
      PERMIT2_SIG,
    ],
  });
}

function permit2TransferFrom(to: string, amount: bigint): Hex {
  return encodeFunctionData({
    abi: PERMIT2_TRANSFER_ABI,
    functionName: 'permitTransferFrom',
    args: [
      { permitted: { token: TOKEN, amount }, nonce: 1n, deadline: PERMIT2_EXPIRY },
      { to: `0x${to}`, requestedAmount: amount },
      SENDER,
      PERMIT2_SIG,
    ],
  });
}

const BATCH_ABI = parseAbi([
  'function multicall(bytes[] data)',
  'function aggregate3((address target, bool allowFailure, bytes callData)[] calls)',
]);

function routerMulticall(calls: Hex[]): Hex {
  return encodeFunctionData({ abi: BATCH_ABI, functionName: 'multicall', args: [calls] });
}

function multicall3(calls: Hex[]): Hex {
  return encodeFunctionData({
    abi: BATCH_ABI,
    functionName: 'aggregate3',
    args: [calls.map((callData) => ({ target: TOKEN, allowFailure: false, callData }))],
  });
}

const TRANSFER_FROM_ABI = parseAbi([
  'function transferFrom(address from, address to, uint256 value)',
]);
const EXECUTE_ABI = parseAbi([
  'function execute(address dest, uint256 value, bytes func)',
]);
const HANDLE_OPS_V06_ABI = parseAbi([
  'function handleOps((address sender, uint256 nonce, bytes initCode, bytes callData, uint256 callGasLimit, uint256 verificationGasLimit, uint256 preVerificationGas, uint256 maxFeePerGas, uint256 maxPriorityFeePerGas, bytes paymasterAndData, bytes signature)[] ops, address beneficiary)',
]);
const SAFE_EXEC_ABI = parseAbi([
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
]);

const BENEFICIARY: Hex = `0x${'22'.repeat(20)}`;
const PAYMASTER: Hex = `0x${'33'.repeat(20)}`;
const DELEGATE: Hex = `0x${'aa'.repeat(20)}`;
const USEROP_SIGNATURE: Hex = `0x${'ab'.repeat(65)}`;
const SAFE_SIGNATURE: Hex = `0x${'ab'.repeat(65)}`;
const ZERO_ADDR: Hex = `0x${'0'.repeat(40)}`;
const AUTH_R: Hex = `0x${'11'.repeat(32)}`;
const AUTH_S: Hex = `0x${'22'.repeat(32)}`;

function execute(dest: Hex, func: Hex): Hex {
  return encodeFunctionData({
    abi: EXECUTE_ABI,
    functionName: 'execute',
    args: [dest, 0n, func],
  });
}

function safeExec(
  data: Hex,
  operation = 0,
  signatures: Hex = SAFE_SIGNATURE,
  to: Hex = TOKEN
): Hex {
  return encodeFunctionData({
    abi: SAFE_EXEC_ABI,
    functionName: 'execTransaction',
    args: [to, 0n, data, operation, 0n, 0n, 0n, ZERO_ADDR, ZERO_ADDR, signatures],
  });
}

/** Safe's MultiSendCallOnly 1.3.0. */
const MULTI_SEND: Hex = '0x40a2accbd92bca938b02010e17a5b8929b49130d';

/** The Safe in the cases that change one. */
const SAFE: Hex = `0x${'5a'.repeat(20)}`;

/** A call that changes the Safe which runs it. */
function safeChange(signature: string, args: readonly unknown[]): Hex {
  const abi = parseAbi([`function ${signature}`] as readonly string[]) as Abi;
  return encodeFunctionData({ abi, args });
}

/** A Safe transaction that runs every call in one batch. */
function safeBatch(calls: Hex[], multiSend: Hex = MULTI_SEND): Hex {
  const packed = calls.map((data) =>
    encodePacked(
      ['uint8', 'address', 'uint256', 'uint256', 'bytes'],
      [0, TOKEN, 0n, BigInt(size(data)), data]
    )
  );
  const data = encodeFunctionData({
    abi: parseAbi(['function multiSend(bytes transactions)']),
    functionName: 'multiSend',
    args: [concat(packed)],
  });
  return safeExec(data, 1, SAFE_SIGNATURE, multiSend);
}

const UNIVERSAL_ROUTER_ABI = parseAbi([
  'function execute(bytes commands, bytes[] inputs)',
]);

function urExecute(commands: Hex, inputs: Hex[]): Hex {
  return encodeFunctionData({
    abi: UNIVERSAL_ROUTER_ABI,
    functionName: 'execute',
    args: [commands, inputs],
  });
}

function urPermit2Permit(spender: string, amount: bigint): Hex {
  return encodeAbiParameters(
    parseAbiParameters(
      '((address token, uint160 amount, uint48 expiration, uint48 nonce) details, address spender, uint256 sigDeadline) permitSingle, bytes signature'
    ),
    [
      {
        details: {
          token: TOKEN,
          amount,
          expiration: Number(PERMIT2_EXPIRY),
          nonce: 1,
        },
        spender: `0x${spender}`,
        sigDeadline: PERMIT2_EXPIRY,
      },
      PERMIT2_SIG,
    ]
  );
}

function urUnwrap(recipient: string): Hex {
  return encodeAbiParameters(
    parseAbiParameters('address recipient, uint256 amountMin'),
    [`0x${recipient}`, 1n]
  );
}

function urSweep(recipient: string): Hex {
  return encodeAbiParameters(
    parseAbiParameters('address token, address recipient, uint256 amountMin'),
    [TOKEN, `0x${recipient}`, 1n]
  );
}

const TOKEN_OUT: Hex = `0x${'dd'.repeat(20)}`;
const COW_APP_DATA: Hex = `0x${'11'.repeat(32)}`;
const COW_TRADE_SIG: Hex = '0xabcd';
const COW_ORDER_UID: Hex = `0x${'ab'.repeat(56)}`;
const COW_ABI = parseAbi([
  'function settle(address[] tokens, uint256[] clearingPrices, (uint256 sellTokenIndex, uint256 buyTokenIndex, address receiver, uint256 sellAmount, uint256 buyAmount, uint32 validTo, bytes32 appData, uint256 feeAmount, uint256 flags, uint256 executedAmount, bytes signature)[] trades, (address target, uint256 value, bytes callData)[][3] interactions)',
  'function setPreSignature(bytes orderUid, bool signed)',
]);

const ONEINCH_EXECUTOR: Hex = `0x${'11'.repeat(20)}`;
const ONEINCH_SRC_RECEIVER: Hex = `0x${'22'.repeat(20)}`;
const ONEINCH_ABI = parseAbi([
  'function swap(address executor, (address srcToken, address dstToken, address srcReceiver, address dstReceiver, uint256 amount, uint256 minReturnAmount, uint256 flags) desc, bytes permit, bytes data)',
  'function unoswapTo(address recipient, address srcToken, uint256 amount, uint256 minReturn, uint256[] pools)',
]);

const ZEROEX_MAKER: Hex = `0x${'11'.repeat(20)}`;
const ZEROEX_POOL: Hex = `0x${'ab'.repeat(32)}`;
const ZEROEX_SIG_R: Hex = `0x${'11'.repeat(32)}`;
const ZEROEX_SIG_S: Hex = `0x${'22'.repeat(32)}`;
const ZEROEX_ABI = parseAbi([
  'function transformERC20(address inputToken, address outputToken, uint256 inputTokenAmount, uint256 minOutputTokenAmount, (uint32 deploymentNonce, bytes data)[] transformations)',
  'function fillLimitOrder((address makerToken, address takerToken, uint128 makerAmount, uint128 takerAmount, uint128 takerTokenFeeAmount, address maker, address taker, address sender, address feeRecipient, bytes32 pool, uint64 expiry, uint256 salt) order, (uint8 signatureType, uint8 v, bytes32 r, bytes32 s) signature, uint128 takerTokenFillAmount)',
]);

function zeroExTransform(callData: Hex = '0x'): Hex {
  return encodeFunctionData({
    abi: ZEROEX_ABI,
    functionName: 'transformERC20',
    args: [
      TOKEN,
      TOKEN_OUT,
      10n,
      9n,
      [{ deploymentNonce: 3, data: callData }],
    ],
  });
}

const WETH: Hex = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
const USDC: Hex = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const DAI: Hex = '0x6b175474e89094c44da98b954eedeac495271d0f';
const UNISWAP_V2_ABI = parseAbi([
  'function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
  'function addLiquidity(address tokenA, address tokenB, uint256 amountADesired, uint256 amountBDesired, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)',
  'function removeLiquidityETH(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)',
]);
const UNISWAP_V2_DEADLINE = 1_900_000_000n;

function uniswapV2ExactTokensForTokens(
  amountIn: bigint,
  amountOutMin: bigint,
  to: string
): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V2_ABI,
    functionName: 'swapExactTokensForTokens',
    args: [amountIn, amountOutMin, [USDC, WETH], `0x${to}`, UNISWAP_V2_DEADLINE],
  });
}

function uniswapV2ExactTokensForETH(
  amountIn: bigint,
  amountOutMin: bigint,
  to: string
): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V2_ABI,
    functionName: 'swapExactTokensForETH',
    args: [amountIn, amountOutMin, [USDC, WETH], `0x${to}`, UNISWAP_V2_DEADLINE],
  });
}

function uniswapV2AddLiquidity(to: string): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V2_ABI,
    functionName: 'addLiquidity',
    args: [USDC, WETH, 10n, 9n, 9n, 8n, `0x${to}`, UNISWAP_V2_DEADLINE],
  });
}

function uniswapV2RemoveLiquidityETH(to: string): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V2_ABI,
    functionName: 'removeLiquidityETH',
    args: [USDC, 10n, 9n, 8n, `0x${to}`, UNISWAP_V2_DEADLINE],
  });
}

const UNISWAP_V3_ABI = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
  'function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum) params)',
]);

function uniswapV3PackedPath(
  tokens: readonly Hex[],
  fees: readonly number[]
): Hex {
  let hex = tokens[0]!.slice(2);
  for (let i = 0; i < fees.length; i++) {
    hex += fees[i]!.toString(16).padStart(6, '0');
    hex += tokens[i + 1]!.slice(2);
  }
  return `0x${hex.toLowerCase()}`;
}

function uniswapV3ExactInputSingle(to: string, amountOutMinimum = 9n): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V3_ABI,
    functionName: 'exactInputSingle',
    args: [
      {
        tokenIn: USDC,
        tokenOut: WETH,
        fee: 3000,
        recipient: `0x${to}`,
        deadline: UNISWAP_V2_DEADLINE,
        amountIn: 10n,
        amountOutMinimum,
        sqrtPriceLimitX96: 0n,
      },
    ],
  });
}

function uniswapV3ExactInputSingleZeroMin(to: string): Hex {
  return uniswapV3ExactInputSingle(to, 0n);
}

const UNISWAP_V3_PAYMENT_ABI = parseAbi([
  'function unwrapWETH9(uint256 amountMinimum, address recipient)',
  'function sweepToken(address token, uint256 amountMinimum, address recipient)',
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params)',
]);

function uniswapV3UnwrapWeth(to: string, amountMinimum = 9n): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V3_PAYMENT_ABI,
    functionName: 'unwrapWETH9',
    args: [amountMinimum, `0x${to}`],
  });
}

function uniswapV3SweepToken(to: string): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V3_PAYMENT_ABI,
    functionName: 'sweepToken',
    args: [USDC, 4n, `0x${to}`],
  });
}

function uniswapV3Router02ExactInputSingle(to: string): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V3_PAYMENT_ABI,
    functionName: 'exactInputSingle',
    args: [
      {
        tokenIn: USDC,
        tokenOut: WETH,
        fee: 3000,
        recipient: `0x${to}`,
        amountIn: 10n,
        amountOutMinimum: 9n,
        sqrtPriceLimitX96: 0n,
      },
    ],
  });
}

function uniswapV3ExactInput(to: string): Hex {
  return encodeFunctionData({
    abi: UNISWAP_V3_ABI,
    functionName: 'exactInput',
    args: [
      {
        path: uniswapV3PackedPath([USDC, WETH, DAI], [3000, 500]),
        recipient: `0x${to}`,
        deadline: UNISWAP_V2_DEADLINE,
        amountIn: 10n,
        amountOutMinimum: 9n,
      },
    ],
  });
}

const SEAPORT_OFFERER: Hex = `0x${'11'.repeat(20)}`;
const SEAPORT_ZONE: Hex = `0x${'22'.repeat(20)}`;
const SEAPORT_ZONE_HASH: Hex = `0x${'ab'.repeat(32)}`;
const SEAPORT_CONDUIT: Hex = `0x${'cd'.repeat(32)}`;
const SEAPORT_SIG: Hex = `0x${'11'.repeat(65)}`;
const SEAPORT_FULFILL_ORDER_SIG: string =
  'function fulfillOrder(((address offerer, address zone, (uint8 itemType, address token, uint256 identifierOrCriteria, uint256 startAmount, uint256 endAmount)[] offer, (uint8 itemType, address token, uint256 identifierOrCriteria, uint256 startAmount, uint256 endAmount, address recipient)[] consideration, uint8 orderType, uint256 startTime, uint256 endTime, bytes32 zoneHash, uint256 salt, bytes32 conduitKey, uint256 totalOriginalConsiderationItems) parameters, bytes signature) order, bytes32 fulfillerConduitKey)';
const SEAPORT_FULFILL_ADVANCED_SIG: string =
  'function fulfillAdvancedOrder(((address offerer, address zone, (uint8 itemType, address token, uint256 identifierOrCriteria, uint256 startAmount, uint256 endAmount)[] offer, (uint8 itemType, address token, uint256 identifierOrCriteria, uint256 startAmount, uint256 endAmount, address recipient)[] consideration, uint8 orderType, uint256 startTime, uint256 endTime, bytes32 zoneHash, uint256 salt, bytes32 conduitKey, uint256 totalOriginalConsiderationItems) parameters, uint120 numerator, uint120 denominator, bytes signature, bytes extraData) advancedOrder, (uint256 orderIndex, uint8 side, uint256 index, uint256 identifier, bytes32[] criteriaProof)[] criteriaResolvers, bytes32 fulfillerConduitKey, address recipient)';
const SEAPORT_FULFILL_ORDER_ABI = parseAbi([
  SEAPORT_FULFILL_ORDER_SIG,
]) as Abi;
const SEAPORT_FULFILL_ADVANCED_ABI = parseAbi([
  SEAPORT_FULFILL_ADVANCED_SIG,
]) as Abi;

function seaportParams(considerationRecipient: string) {
  return {
    offerer: SEAPORT_OFFERER,
    zone: SEAPORT_ZONE,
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
        token: `0x${'0'.repeat(40)}` as Hex,
        identifierOrCriteria: 0n,
        startAmount: 10n,
        endAmount: 10n,
        recipient: `0x${considerationRecipient.toLowerCase()}` as Hex,
      },
    ],
    orderType: 0,
    startTime: 1_700_000_000n,
    endTime: 1_900_000_000n,
    zoneHash: SEAPORT_ZONE_HASH,
    salt: 9n,
    conduitKey: SEAPORT_CONDUIT,
    totalOriginalConsiderationItems: 1n,
  };
}

function seaportFulfillOrder(considerationRecipient: string = RECIPIENT): Hex {
  return encodeFunctionData({
    abi: SEAPORT_FULFILL_ORDER_ABI,
    functionName: 'fulfillOrder',
    args: [
      {
        parameters: seaportParams(considerationRecipient),
        signature: SEAPORT_SIG,
      },
      SEAPORT_CONDUIT,
    ],
  });
}

function seaportFulfillAdvanced(extraData: Hex = '0x'): Hex {
  return encodeFunctionData({
    abi: SEAPORT_FULFILL_ADVANCED_ABI,
    functionName: 'fulfillAdvancedOrder',
    args: [
      {
        parameters: seaportParams(RECIPIENT),
        numerator: 1n,
        denominator: 1n,
        signature: SEAPORT_SIG,
        extraData,
      },
      [],
      SEAPORT_CONDUIT,
      `0x${RECIPIENT}`,
    ],
  });
}

function zeroExFillLimit(opts: { feeRecipient?: string; taker?: string } = {}): Hex {
  const feeRecipient = `0x${(opts.feeRecipient ?? '0'.repeat(40)).toLowerCase()}` as Hex;
  const taker = `0x${(opts.taker ?? RECIPIENT).toLowerCase()}` as Hex;
  return encodeFunctionData({
    abi: ZEROEX_ABI,
    functionName: 'fillLimitOrder',
    args: [
      {
        makerToken: TOKEN_OUT,
        takerToken: TOKEN,
        makerAmount: 9n,
        takerAmount: 10n,
        takerTokenFeeAmount: 1n,
        maker: ZEROEX_MAKER,
        taker,
        sender: `0x${'0'.repeat(40)}`,
        feeRecipient,
        pool: ZEROEX_POOL,
        expiry: 1_900_000_000n,
        salt: 8n,
      },
      { signatureType: 2, v: 27, r: ZEROEX_SIG_R, s: ZEROEX_SIG_S },
      10n,
    ],
  });
}

function oneInchSwap(opts: { callData?: Hex; dstReceiver?: string } = {}): Hex {
  const dstReceiver = `0x${(opts.dstReceiver ?? RECIPIENT).toLowerCase()}` as Hex;
  return encodeFunctionData({
    abi: ONEINCH_ABI,
    functionName: 'swap',
    args: [
      ONEINCH_EXECUTOR,
      {
        srcToken: TOKEN,
        dstToken: TOKEN_OUT,
        srcReceiver: ONEINCH_SRC_RECEIVER,
        dstReceiver,
        amount: 10n,
        minReturnAmount: 9n,
        flags: 0n,
      },
      '0x',
      opts.callData ?? '0x',
    ],
  });
}

function cowSettle(opts: {
  receiver?: string;
  callData?: Hex;
  target?: Hex;
} = {}): Hex {
  const receiver = `0x${(opts.receiver ?? RECIPIENT).toLowerCase()}` as Hex;
  const hasInteraction = opts.callData != null || opts.target != null;
  const interactions: [
    { target: Hex; value: bigint; callData: Hex }[],
    { target: Hex; value: bigint; callData: Hex }[],
    { target: Hex; value: bigint; callData: Hex }[],
  ] = hasInteraction
    ? [
        [
          {
            target: opts.target ?? TOKEN,
            value: 0n,
            callData: opts.callData ?? '0x',
          },
        ],
        [],
        [],
      ]
    : [[], [], []];
  return encodeFunctionData({
    abi: COW_ABI,
    functionName: 'settle',
    args: [
      [TOKEN, TOKEN_OUT],
      [1n, 2n],
      [
        {
          sellTokenIndex: 0n,
          buyTokenIndex: 1n,
          receiver,
          sellAmount: 10n,
          buyAmount: 9n,
          validTo: 1_900_000_000,
          appData: COW_APP_DATA,
          feeAmount: 1n,
          flags: 0n,
          executedAmount: 0n,
          signature: COW_TRADE_SIG,
        },
      ],
      interactions,
    ],
  });
}

function handleOpsV06(callData: Hex, paymasterAndData: Hex = '0x'): Hex {
  return encodeFunctionData({
    abi: HANDLE_OPS_V06_ABI,
    functionName: 'handleOps',
    args: [
      [
        {
          sender: SENDER,
          nonce: 1n,
          initCode: '0x',
          callData,
          callGasLimit: 80_000n,
          verificationGasLimit: 90_000n,
          preVerificationGas: 21_000n,
          maxFeePerGas: 30n,
          maxPriorityFeePerGas: 2n,
          paymasterAndData,
          signature: USEROP_SIGNATURE,
        },
      ],
      BENEFICIARY,
    ],
  });
}

function eip7702Tx(chainId: number, delegate: Hex): Hex {
  return serializeTransaction({
    type: 'eip7702',
    chainId: 1,
    nonce: 4,
    maxPriorityFeePerGas: 1n,
    maxFeePerGas: 2n,
    gas: 50_000n,
    to: TX_TARGET,
    value: 0n,
    data: '0x',
    authorizationList: [
      {
        chainId,
        address: delegate,
        nonce: 0,
        r: AUTH_R,
        s: AUTH_S,
        yParity: 1,
      },
    ],
  });
}

function eip1559Tx(data: Hex, chainId: number, value = 0n, to: Hex = TX_TARGET): Hex {
  return serializeTransaction({
    type: 'eip1559',
    chainId,
    nonce: 7,
    gas: 60_000n,
    maxPriorityFeePerGas: 2_000_000_000n,
    maxFeePerGas: 30_000_000_000n,
    to,
    value,
    data,
  });
}

/** Legacy EIP-155 tx with a fixed placeholder signature (never broadcast). */
function legacyTx(data: Hex, chainId: number): Hex {
  return serializeTransaction(
    {
      type: 'legacy',
      chainId,
      nonce: 1,
      gas: 60_000n,
      gasPrice: 10_000_000_000n,
      to: TX_TARGET,
      value: 0n,
      data,
    },
    {
      r: `0x${'11'.repeat(32)}`,
      s: `0x${'22'.repeat(32)}`,
      v: BigInt(chainId * 2 + 35),
    }
  );
}

/**
 * Deterministic Solana key from a label. Ed25519 signatures are
 * deterministic too, so the serialized transactions never change.
 * These keys are throwaway fixtures and must never hold funds.
 */
function fixtureKey(label: string): Keypair {
  const seed = Buffer.alloc(32);
  Buffer.from(`tx-sim-risk:${label}`, 'utf8').copy(seed);
  return Keypair.fromSeed(seed);
}

const BLOCKHASH = PublicKey.default.toBase58();

function signedSolanaTx(
  payer: Keypair,
  ...ixs: TransactionInstruction[]
): string {
  const tx = new Transaction({
    feePayer: payer.publicKey,
    recentBlockhash: BLOCKHASH,
  }).add(...ixs);
  tx.sign(payer);
  return Buffer.from(tx.serialize()).toString('base64');
}

function solanaTransfer(): string {
  const payer = fixtureKey('transfer-payer');
  return signedSolanaTx(
    payer,
    SystemProgram.transfer({
      fromPubkey: payer.publicKey,
      toPubkey: fixtureKey('transfer-recipient').publicKey,
      lamports: 5_000,
    })
  );
}

function solanaDrainer(): string {
  const payer = fixtureKey('drainer-payer');
  return signedSolanaTx(
    payer,
    new TransactionInstruction({
      programId: new PublicKey(SEED_DRAINER_PROGRAM_ID),
      keys: [{ pubkey: payer.publicKey, isSigner: true, isWritable: true }],
      data: Buffer.from([1, 2, 3]),
    })
  );
}

function solanaAta(useWrongAccount: boolean): string {
  const payer = fixtureKey('ata-payer');
  const wallet = fixtureKey('ata-wallet').publicKey;
  const mint = fixtureKey('ata-mint').publicKey;
  const account = useWrongAccount
    ? fixtureKey('ata-impostor').publicKey
    : getAssociatedTokenAddressSync(mint, wallet);
  return signedSolanaTx(
    payer,
    createAssociatedTokenAccountIdempotentInstruction(
      payer.publicKey,
      account,
      wallet,
      mint
    )
  );
}

function solanaSplTransferChecked(): string {
  const payer = fixtureKey('spl-transfer-payer');
  return signedSolanaTx(
    payer,
    createTransferCheckedInstruction(
      fixtureKey('spl-transfer-source').publicKey,
      fixtureKey('spl-transfer-mint').publicKey,
      fixtureKey('spl-transfer-dest').publicKey,
      payer.publicKey,
      1_500_000n,
      6
    )
  );
}

function solanaSplSetAuthority(): string {
  const payer = fixtureKey('spl-authority-payer');
  return signedSolanaTx(
    payer,
    createSetAuthorityInstruction(
      fixtureKey('spl-authority-account').publicKey,
      payer.publicKey,
      AuthorityType.AccountOwner,
      fixtureKey('spl-authority-next').publicKey
    )
  );
}

function solanaAssign(): string {
  const payer = fixtureKey('assign-payer');
  return signedSolanaTx(
    payer,
    SystemProgram.assign({
      accountPubkey: payer.publicKey,
      programId: fixtureKey('assign-program').publicKey,
    })
  );
}

function solanaDurableNonce(): string {
  const payer = fixtureKey('nonce-payer');
  return signedSolanaTx(
    payer,
    SystemProgram.nonceAdvance({
      noncePubkey: fixtureKey('nonce-account').publicKey,
      authorizedPubkey: payer.publicKey,
    }),
    SystemProgram.transfer({
      fromPubkey: payer.publicKey,
      toPubkey: fixtureKey('nonce-recipient').publicKey,
      lamports: 7_000,
    })
  );
}

function solanaUnknownProgram(): string {
  const payer = fixtureKey('unknown-program-payer');
  return signedSolanaTx(
    payer,
    new TransactionInstruction({
      programId: fixtureKey('unknown-program').publicKey,
      keys: [{ pubkey: payer.publicKey, isSigner: true, isWritable: true }],
      data: Buffer.from([9]),
    })
  );
}

function solanaSplApprove(amount: bigint): string {
  const payer = fixtureKey('spl-approve-payer');
  return signedSolanaTx(
    payer,
    createApproveInstruction(
      fixtureKey('spl-approve-source').publicKey,
      fixtureKey('spl-approve-delegate').publicKey,
      payer.publicKey,
      amount
    )
  );
}

function solanaSplClose(toOwner: boolean): string {
  const payer = fixtureKey('spl-close-payer');
  return signedSolanaTx(
    payer,
    createCloseAccountInstruction(
      fixtureKey('spl-close-account').publicKey,
      toOwner ? payer.publicKey : fixtureKey('spl-close-thief').publicKey,
      payer.publicKey
    )
  );
}

function evm(
  id: string,
  description: string,
  input: string,
  expect: DatasetCase['expect'],
  extra: Pick<DatasetCase, 'from' | 'to' | 'config'> = {}
): DatasetCase {
  return { id, chain: 'evm', description, input, ...extra, expect };
}

function solana(
  id: string,
  description: string,
  input: string,
  expect: DatasetCase['expect']
): DatasetCase {
  return { id, chain: 'solana', description, input, expect };
}

/**
 * Build the example dataset from code. `npm run dataset` writes this to
 * examples/dataset/cases.json, and a test fails if the two drift apart.
 * Expectations are written by hand, not copied from decoder output.
 */
export function buildExampleDataset(): Dataset {
  const cases: DatasetCase[] = [
    evm('erc20-unlimited-approve', 'approve() for max uint256 to a router contract.',
      approve(ROUTER, MAX_UINT),
      { type: 'erc20_approve', risks: ['unlimited_approval'], severity: 'high' }),
    evm('erc20-limited-approve', 'approve() for 100 units to a router contract.',
      approve(ROUTER, '64'),
      { type: 'erc20_approve', risks: [], severity: 'info' }),
    evm('erc20-revoke-approve', 'approve() for zero, which revokes the allowance.',
      approve(PHISHING_DRAINER, '0'),
      { type: 'erc20_approve', risks: [], severity: 'info' }),
    evm('erc20-phishing-approve', 'Finite approve() to a spender on the phishing seed list.',
      approve(PHISHING_DRAINER, '64'),
      { type: 'erc20_approve', risks: ['phishing_spender'], severity: 'high' }),
    evm('erc20-blocklisted-approve', 'Finite approve() to a spender on the example block list.',
      approve(BLOCKED, '64'),
      { type: 'erc20_approve', risks: ['blocklisted_spender'], severity: 'high' },
      { config: RISK_LISTS }),
    evm('erc20-unlimited-permit', 'EIP-2612 permit() for max uint256 to a router contract.',
      eip2612Permit(ROUTER, (1n << 256n) - 1n),
      { type: 'erc20_permit', risks: ['unlimited_permit'], severity: 'high' }),
    evm('erc20-phishing-permit', 'Finite EIP-2612 permit() to a spender on the phishing seed list.',
      eip2612Permit(PHISHING_DRAINER, 100n),
      { type: 'erc20_permit', risks: ['phishing_spender'], severity: 'high' }),
    evm('dai-permit-allowed', 'DAI-style permit(allowed=true) with no expiry to a router.',
      daiPermit(ROUTER, true),
      { type: 'erc20_permit', risks: ['unlimited_permit'], severity: 'high' }),
    evm('dai-permit-revoke', 'DAI-style permit(allowed=false), which revokes the allowance.',
      daiPermit(PHISHING_DRAINER, false),
      { type: 'erc20_permit', risks: [], severity: 'info' }),
    evm('permit2-unlimited-approve', 'Permit2 approve() for type(uint160).max that never expires.',
      permit2Approve(ROUTER, MAX_UINT160, MAX_UINT48),
      { type: 'permit2', risks: ['unlimited_approval', 'permit2_no_expiry'], severity: 'high' }),
    evm('permit2-phishing-permit', 'Finite Permit2 permit() to a spender on the phishing seed list.',
      permit2Permit(PHISHING_DRAINER, 100n, PERMIT2_EXPIRY),
      { type: 'permit2', risks: ['phishing_spender'], severity: 'high' }),
    evm('permit2-transfer-from', 'Permit2 permitTransferFrom() of 80 units to a named recipient.',
      permit2TransferFrom(RECIPIENT, 80n),
      { type: 'permit2', risks: [], severity: 'info' }),
    evm('permit2-phishing-transfer', 'Permit2 permitTransferFrom() to a phishing-listed recipient.',
      permit2TransferFrom(PHISHING_DRAINER, 80n),
      { type: 'permit2', risks: ['phishing_spender'], severity: 'high' }),
    evm('multicall-hidden-unlimited-approve', 'Router multicall() that bundles a transfer with an unlimited approve.',
      routerMulticall([transfer(RECIPIENT, 'ff'), approve(ROUTER, MAX_UINT)]),
      { type: 'multicall', risks: ['unlimited_approval', 'multicall_batched_grant'], severity: 'high' },
      { from: SENDER }),
    evm('multicall3-plain-transfers', 'Multicall3 aggregate3() with two plain transfers and no grants.',
      multicall3([transfer(RECIPIENT, '1'), transfer(RECIPIENT, '2')]),
      { type: 'multicall', risks: [], severity: 'info' }),
    evm('erc4337-calldata-approve', 'EntryPoint handleOps whose execute() callData is an unlimited approve.',
      handleOpsV06(execute(TOKEN, approve(ROUTER, MAX_UINT))),
      { type: 'erc4337_userop', risks: ['erc4337_calldata_approval', 'unlimited_approval'], severity: 'high' }),
    evm('erc4337-paymaster', 'EntryPoint handleOps with a paymaster and a plain token transfer.',
      handleOpsV06(execute(TOKEN, transfer(RECIPIENT, '50')), PAYMASTER),
      { type: 'erc4337_userop', risks: ['erc4337_paymaster'], severity: 'warn' }),
    evm('eip7702-delegation', 'Type-4 transaction designating a contract on chain 1.',
      eip7702Tx(1, DELEGATE),
      { type: 'eip7702', risks: ['eip7702_delegation'], severity: 'high' }),
    evm('eip7702-broad-delegate', 'Type-4 transaction with chain_id 0, valid on every chain.',
      eip7702Tx(0, DELEGATE),
      { type: 'eip7702', risks: ['eip7702_delegation', 'eip7702_broad_delegate'], severity: 'high' }),
    evm('safe-hidden-unlimited-approve', 'Safe execTransaction whose inner calldata is an unlimited approve.',
      safeExec(approve(ROUTER, MAX_UINT)),
      { type: 'safe_exec', risks: ['unlimited_approval', 'safe_hidden_grant'], severity: 'high' }),
    evm('safe-delegatecall', 'Safe execTransaction with DelegateCall and empty inner data.',
      safeExec('0x', 1),
      { type: 'safe_exec', risks: ['safe_delegatecall'], severity: 'high' }),
    evm('safe-unsigned-transfer', 'Safe execTransaction with no packed signatures wrapping a transfer.',
      safeExec(transfer(RECIPIENT, '0a'), 0, '0x'),
      { type: 'safe_exec', risks: ['safe_missing_signatures'], severity: 'warn' }),
    evm('safe-batch-hidden-approve', 'Safe multiSend batch with an unlimited approve to a phishing-listed address behind a transfer.',
      safeBatch([transfer(RECIPIENT, '0a'), approve(PHISHING_DRAINER, MAX_UINT)]),
      { type: 'safe_exec', risks: ['unlimited_approval', 'phishing_spender', 'multicall_batched_grant', 'safe_hidden_grant'], severity: 'high' }),
    evm('safe-batch-copycat-contract', 'Safe batch of one transfer sent through a contract that is not a Safe MultiSend.',
      safeBatch([transfer(RECIPIENT, '0a')], DELEGATE),
      { type: 'safe_exec', risks: ['safe_delegatecall'], severity: 'high' }),
    evm('safe-enable-module', 'Safe transaction that enables a module, which can then spend without a signature.',
      safeExec(safeChange('enableModule(address module)', [DELEGATE]), 0, SAFE_SIGNATURE, SAFE),
      { type: 'safe_exec', risks: ['safe_module_enabled'], severity: 'high' }, { to: SAFE }),
    evm('safe-add-owner-threshold-one', 'Safe transaction that adds an owner and leaves the threshold at one.',
      safeExec(safeChange('addOwnerWithThreshold(address owner, uint256 threshold)', [`0x${RECIPIENT}`, 1n]), 0, SAFE_SIGNATURE, SAFE),
      { type: 'safe_exec', risks: ['safe_signers_changed', 'safe_single_signature'], severity: 'high' }, { to: SAFE }),
    evm('universal-router-hidden-permit', 'Universal Router execute whose first command is an unlimited Permit2 permit.',
      urExecute('0x0a', [urPermit2Permit(ROUTER, MAX_UINT160)]),
      { type: 'universal_router', risks: ['unlimited_permit', 'universal_router_hidden_grant'], severity: 'high' }),
    evm('universal-router-phishing-sweep', 'Universal Router sweep() to a phishing-listed recipient.',
      urExecute('0x04', [urSweep(PHISHING_DRAINER)]),
      { type: 'universal_router', risks: ['phishing_spender'], severity: 'high' }),
    evm('universal-router-unwrap', 'Universal Router unwrapWETH() to a normal recipient.',
      urExecute('0x0c', [urUnwrap(RECIPIENT)]),
      { type: 'universal_router', risks: [], severity: 'info' }),
    evm('cowswap-hidden-unlimited-approve', 'CowSwap settle whose first interaction is an unlimited approve.',
      cowSettle({ callData: approve(ROUTER, MAX_UINT) }),
      { type: 'cowswap', risks: ['unlimited_approval', 'cowswap_hidden_grant'], severity: 'high' }),
    evm('cowswap-phishing-receiver', 'CowSwap settle whose trade receiver is on the phishing seed list.',
      cowSettle({ receiver: PHISHING_DRAINER }),
      { type: 'cowswap', risks: ['phishing_spender'], severity: 'high' }),
    evm('cowswap-set-presignature', 'CowSwap setPreSignature(true) for a 56-byte order UID.',
      encodeFunctionData({
        abi: COW_ABI,
        functionName: 'setPreSignature',
        args: [COW_ORDER_UID, true],
      }),
      { type: 'cowswap', risks: [], severity: 'info' }),
    evm('oneinch-hidden-unlimited-approve', '1inch swap whose executor calldata is an unlimited approve.',
      oneInchSwap({ callData: approve(ROUTER, MAX_UINT) }),
      { type: 'oneinch', risks: ['unlimited_approval', 'oneinch_hidden_grant'], severity: 'high' }),
    evm('oneinch-phishing-receiver', '1inch swap whose dstReceiver is on the phishing seed list.',
      oneInchSwap({ dstReceiver: PHISHING_DRAINER }),
      { type: 'oneinch', risks: ['phishing_spender'], severity: 'high' }),
    evm('oneinch-unoswap', '1inch unoswapTo() of 10 units to a normal recipient.',
      encodeFunctionData({
        abi: ONEINCH_ABI,
        functionName: 'unoswapTo',
        args: [`0x${RECIPIENT}`, TOKEN, 10n, 9n, [1n]],
      }),
      { type: 'oneinch', risks: [], severity: 'info' }),
    evm('zeroex-hidden-unlimited-approve', '0x transformERC20 whose first transformer is an unlimited approve.',
      zeroExTransform(approve(ROUTER, MAX_UINT)),
      { type: 'zeroex', risks: ['unlimited_approval', 'zeroex_hidden_grant'], severity: 'high' }),
    evm('zeroex-phishing-fee-recipient', '0x fillLimitOrder whose feeRecipient is on the phishing seed list.',
      zeroExFillLimit({ feeRecipient: PHISHING_DRAINER, taker: '0'.repeat(40) }),
      { type: 'zeroex', risks: ['phishing_spender'], severity: 'high' }),
    evm('zeroex-fill-limit', '0x fillLimitOrder of 10 units to a normal exclusive taker.',
      zeroExFillLimit(),
      { type: 'zeroex', risks: [], severity: 'info' }),
    evm('seaport-hidden-unlimited-approve', 'Seaport fulfillAdvancedOrder whose extraData is an unlimited approve.',
      seaportFulfillAdvanced(approve(ROUTER, MAX_UINT)),
      { type: 'seaport', risks: ['unlimited_approval', 'seaport_hidden_grant'], severity: 'high' }),
    evm('seaport-phishing-recipient', 'Seaport fulfillOrder whose consideration recipient is on the phishing seed list.',
      seaportFulfillOrder(PHISHING_DRAINER),
      { type: 'seaport', risks: ['phishing_spender'], severity: 'high' }),
    evm('seaport-fulfill-order', 'Seaport fulfillOrder of one ERC-721 for 10 wei to a normal recipient.',
      seaportFulfillOrder(),
      { type: 'seaport', risks: [], severity: 'info' }),
    evm('uniswap-v2-exact-tokens', 'Uniswap V2 swapExactTokensForTokens of 10 USDC for at least 9 WETH to a normal recipient.',
      uniswapV2ExactTokensForTokens(10n, 9n, RECIPIENT),
      { type: 'uniswap_v2', risks: [], severity: 'info' }),
    evm('uniswap-v2-zero-min-output', 'Uniswap V2 swapExactTokensForETH of 10 USDC with amountOutMin zero.',
      uniswapV2ExactTokensForETH(10n, 0n, RECIPIENT),
      { type: 'uniswap_v2', risks: ['uniswap_v2_zero_min_output'], severity: 'warn' }),
    evm('uniswap-v2-phishing-recipient', 'Uniswap V2 swapExactTokensForTokens whose recipient is on the phishing seed list.',
      uniswapV2ExactTokensForTokens(10n, 9n, PHISHING_DRAINER),
      { type: 'uniswap_v2', risks: ['phishing_spender'], severity: 'high' }),
    evm('uniswap-v2-add-liquidity', 'Uniswap V2 addLiquidity of 10 USDC and 9 WETH to a normal recipient.',
      uniswapV2AddLiquidity(RECIPIENT),
      { type: 'uniswap_v2', risks: [], severity: 'info' }),
    evm('uniswap-v2-remove-liquidity-eth', 'Uniswap V2 removeLiquidityETH of 10 LP tokens to a normal recipient.',
      uniswapV2RemoveLiquidityETH(RECIPIENT),
      { type: 'uniswap_v2', risks: [], severity: 'info' }),
    evm('uniswap-v2-liquidity-phishing-recipient', 'Uniswap V2 addLiquidity whose LP recipient is on the phishing seed list.',
      uniswapV2AddLiquidity(PHISHING_DRAINER),
      { type: 'uniswap_v2', risks: ['phishing_spender'], severity: 'high' }),
    evm('uniswap-v3-exact-input-single', 'Uniswap V3 SwapRouter exactInputSingle of 10 USDC for at least 9 WETH to a normal recipient.',
      uniswapV3ExactInputSingle(RECIPIENT),
      { type: 'uniswap_v3', risks: [], severity: 'info' }),
    evm('uniswap-v3-zero-min-output', 'Uniswap V3 SwapRouter exactInputSingle of 10 USDC with amountOutMinimum zero.',
      uniswapV3ExactInputSingleZeroMin(RECIPIENT),
      { type: 'uniswap_v3', risks: ['uniswap_v3_zero_min_output'], severity: 'warn' }),
    evm('uniswap-v3-exact-input-multihop', 'Uniswap V3 SwapRouter exactInput of 10 USDC through WETH to DAI for a normal recipient.',
      uniswapV3ExactInput(RECIPIENT),
      { type: 'uniswap_v3', risks: [], severity: 'info' }),
    evm('uniswap-v3-phishing-recipient', 'Uniswap V3 SwapRouter exactInputSingle whose recipient is on the phishing seed list.',
      uniswapV3ExactInputSingle(PHISHING_DRAINER),
      { type: 'uniswap_v3', risks: ['phishing_spender'], severity: 'high' }),
    evm('uniswap-v3-unwrap-weth', 'Uniswap SwapRouter02 unwrapWETH9 of leftover WETH to a normal recipient.',
      uniswapV3UnwrapWeth(RECIPIENT),
      { type: 'uniswap_v3', risks: [], severity: 'info' }),
    evm('uniswap-v3-sweep-phishing', 'Uniswap SwapRouter02 sweepToken whose recipient is on the phishing seed list.',
      uniswapV3SweepToken(PHISHING_DRAINER),
      { type: 'uniswap_v3', risks: ['phishing_spender'], severity: 'high' }),
    evm('uniswap-v3-multicall-unwrap-phishing', 'SwapRouter02 multicall of exactInputSingle plus unwrapWETH9 to a phishing-listed recipient.',
      routerMulticall([
        uniswapV3Router02ExactInputSingle(RECIPIENT),
        uniswapV3UnwrapWeth(PHISHING_DRAINER),
      ]),
      { type: 'multicall', risks: ['phishing_spender'], severity: 'high' }),
    evm('erc20-plain-transfer', 'transfer() of 255 units from a named sender.',
      transfer(RECIPIENT, 'ff'),
      { type: 'erc20_transfer', risks: [], severity: 'info' },
      { from: SENDER }),
    evm('erc20-burn-transfer', 'transfer() to the zero address.',
      transfer('0'.repeat(40), '0a'),
      { type: 'erc20_transfer', risks: ['burn_to_zero_address'], severity: 'warn' }),
    evm('erc20-increase-allowance', 'increaseAllowance() by 42 units for a router.',
      increaseAllowance(ROUTER, '2a'),
      { type: 'erc20_increaseAllowance', risks: [], severity: 'info' }),
    evm('erc20-increase-allowance-phishing', 'increaseAllowance() for a phishing-listed spender.',
      increaseAllowance(PHISHING_DRAINER, '2a'),
      { type: 'erc20_increaseAllowance', risks: ['phishing_spender'], severity: 'high' }),
    evm('erc20-decrease-allowance', 'decreaseAllowance() by 7 units for a router.',
      decreaseAllowance(ROUTER, '07'),
      { type: 'erc20_decreaseAllowance', risks: [], severity: 'info' }),
    evm('nft-approve-all', 'setApprovalForAll(true) to a router operator.',
      setApprovalForAll(ROUTER, true),
      { type: 'nft_setApprovalForAll', risks: ['erc721_approve_all', 'erc1155_approve_all'], severity: 'high' }),
    evm('nft-revoke-all', 'setApprovalForAll(false), an operator revocation.',
      setApprovalForAll(ROUTER, false),
      { type: 'nft_setApprovalForAll', risks: [], severity: 'info' }),
    evm('erc721-approve-bayc', 'approve() of token 42 on Bored Ape Yacht Club, named with --to.',
      approve(ROUTER, '2a'),
      { type: 'erc721_approve', risks: [], severity: 'info' },
      { to: BAYC }),
    evm('erc721-approve-phishing', 'approve() of token 1 on BAYC to a phishing-listed operator.',
      approve(PHISHING_DRAINER, '01'),
      { type: 'erc721_approve', risks: ['phishing_spender'], severity: 'high' },
      { to: BAYC }),
    evm('erc721-approve-packed-id', 'approve() whose second argument is an Art Blocks-style packed token id.',
      approve(ROUTER, (18_000_047n).toString(16)),
      { type: 'erc721_approve', risks: [], severity: 'info' }),
    evm('rawtx-erc721-approve', 'EIP-1559 tx calling BAYC approve() for token 3.',
      eip1559Tx(approve(ROUTER, '03'), 1, 0n, BAYC),
      { type: 'erc721_approve', risks: [], severity: 'info' }),
    evm('abi-transfer-from', 'transferFrom() decoded through the common ABI set.',
      encodeFunctionData({
        abi: TRANSFER_FROM_ABI,
        functionName: 'transferFrom',
        args: [SENDER, `0x${RECIPIENT}`, 500n],
      }),
      { type: 'abi_call', risks: [], severity: 'info' }),
    evm('rawtx-eip1559-unlimited-approve', 'Unsigned EIP-1559 tx on chain 1 wrapping an unlimited approve.',
      eip1559Tx(approve(ROUTER, MAX_UINT), 1),
      { type: 'erc20_approve', risks: ['unlimited_approval'], severity: 'high' }),
    evm('rawtx-legacy-burn', 'Legacy EIP-155 tx on chain 137 wrapping a burn transfer.',
      legacyTx(transfer('0'.repeat(40), '01'), 137),
      { type: 'erc20_transfer', risks: ['burn_to_zero_address'], severity: 'warn' }),
    evm('rawtx-native-transfer', 'EIP-1559 tx sending 0.5 ETH with empty calldata.',
      eip1559Tx('0x', 1, 500_000_000_000_000_000n, `0x${RECIPIENT}`),
      { type: 'native_transfer', risks: [], severity: 'info' }),
    evm('rawtx-unknown-call-phishing', 'EIP-1559 tx sending 1 ETH with an unknown call to a phishing-listed contract.',
      eip1559Tx('0x4e71d92d', 1, 1_000_000_000_000_000_000n, `0x${PHISHING_DRAINER}`),
      { type: 'unknown_call', risks: ['unchecked_call', 'phishing_spender'], severity: 'high' }),
    evm('rawtx-value-on-approve', 'EIP-1559 tx attaching 1 ETH to a non-payable approve.',
      eip1559Tx(approve(ROUTER, '64'), 1, 1_000_000_000_000_000_000n),
      { type: 'erc20_approve', risks: ['native_value_nonpayable_call'], severity: 'warn' }),
    evm('typed-data-permit2-limited', 'Permit2 PermitSingle to sign, for 100 units until a set date.',
      signedPermit2(ROUTER, '100', PERMIT_DEADLINE.toString()),
      { type: 'typed_data', risks: [], severity: 'info' }),
    evm('typed-data-permit2-drainer', 'Permit2 PermitSingle to sign, unlimited and without end, for a phishing-listed spender.',
      signedPermit2(PHISHING_DRAINER, ((1n << 160n) - 1n).toString(), FAR_FUTURE),
      { type: 'typed_data', risks: ['unlimited_permit', 'permit2_no_expiry', 'phishing_spender'], severity: 'high' }),
    evm('typed-data-seaport-listing', 'Seaport listing to sign: one NFT for 1 ETH.',
      signedListing('1000000000000000000'),
      { type: 'typed_data', risks: [], severity: 'info' }),
    evm('typed-data-seaport-unpaid', 'Seaport listing to sign: one NFT for 1 wei.',
      signedListing('1'),
      { type: 'typed_data', risks: ['seaport_unpaid_order'], severity: 'high' }),
    evm('typed-data-safe-approve', 'SafeTx to sign whose call is an unlimited approve.',
      signedSafeTx(approve(ROUTER, MAX_UINT)),
      { type: 'typed_data', risks: ['unlimited_approval', 'safe_hidden_grant'], severity: 'high' }),
    evm('typed-data-transfer-drainer', 'EIP-3009 transfer to sign that pays a phishing-listed address.',
      signedTransfer(PHISHING_DRAINER),
      { type: 'typed_data', risks: ['phishing_spender'], severity: 'high' }),
    solana('solana-system-transfer', 'Signed legacy SOL transfer with no risks.',
      solanaTransfer(),
      { type: 'solana_tx', risks: [], severity: 'info' }),
    solana('solana-drainer-invoke', 'Direct invoke of a program on the suspicious seed list.',
      solanaDrainer(),
      { type: 'solana_tx', risks: ['solana_suspicious_cpi'], severity: 'high' }),
    solana('solana-ata-create', 'createIdempotent for the correctly derived associated token account.',
      solanaAta(false),
      { type: 'solana_tx', risks: [], severity: 'info' }),
    solana('solana-ata-mismatch', 'createIdempotent naming an account that is not the derived ATA.',
      solanaAta(true),
      { type: 'solana_tx', risks: ['solana_ata_mismatch'], severity: 'warn' }),
    solana('solana-spl-transfer-checked', 'SPL Token TransferChecked of 1.5 tokens with 6 decimals.',
      solanaSplTransferChecked(),
      { type: 'solana_tx', risks: [], severity: 'info' }),
    solana('solana-spl-set-authority', 'SPL Token SetAuthority reassigning account owner.',
      solanaSplSetAuthority(),
      { type: 'solana_tx', risks: ['solana_authority_change'], severity: 'high' }),
    solana('solana-spl-approve-unlimited', 'SPL Token Approve of the largest possible amount.',
      solanaSplApprove((1n << 64n) - 1n),
      { type: 'solana_tx', risks: ['unlimited_approval'], severity: 'high' }),
    solana('solana-spl-close-own', 'SPL Token CloseAccount that pays the owner, as unwrapping SOL does.',
      solanaSplClose(true),
      { type: 'solana_tx', risks: [], severity: 'info' }),
    solana('solana-spl-close-to-other', 'SPL Token CloseAccount that pays someone other than the owner.',
      solanaSplClose(false),
      { type: 'solana_tx', risks: ['solana_close_to_other'], severity: 'warn' }),
    solana('solana-wallet-assign', 'System Assign that hands the fee payer wallet to another program.',
      solanaAssign(),
      { type: 'solana_tx', risks: ['solana_account_assign'], severity: 'high' }),
    solana('solana-durable-nonce-transfer', 'SOL transfer on a durable nonce, which stays valid after it is signed.',
      solanaDurableNonce(),
      { type: 'solana_tx', risks: ['solana_durable_nonce'], severity: 'warn' }),
    solana('solana-unknown-program', 'Call to a program no rule knows, so the report says it was not checked.',
      solanaUnknownProgram(),
      { type: 'solana_tx', risks: ['unchecked_call'], severity: 'warn' }),
  ];
  return { version: DATASET_VERSION, cases };
}

/** Stable JSON text for the dataset file (2-space indent, trailing newline). */
export function serializeDataset(dataset: Dataset): string {
  return `${JSON.stringify(dataset, null, 2)}\n`;
}
