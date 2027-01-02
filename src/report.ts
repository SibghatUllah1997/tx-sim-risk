import { decodeApprove } from './evm/approval';
import { decodeErc20Transfer } from './evm/transfer';
import {
  decodeErc20Permit,
  unlimitedPermitRisks,
  UNLIMITED_PERMIT_RISK,
  type PermitVariant,
} from './evm/permit';
import {
  decodePermit2,
  PERMIT2_NO_EXPIRY_RISK,
  permit2ExpiryRisks,
  permit2UnlimitedApproval,
  permit2UnlimitedPermit,
  type Permit2Decoded,
  type Permit2Variant,
} from './evm/permit2';
import {
  decodeMulticall,
  MAX_MULTICALL_DEPTH,
  MULTICALL_BATCHED_GRANT_RISK,
  type MulticallDecoded,
  type MulticallVariant,
} from './evm/multicall';
import {
  decodeHandleOps,
  ERC4337_CALLDATA_APPROVAL_RISK,
  ERC4337_PAYMASTER_RISK,
  type HandleOpsDecoded,
  type UserOpVersion,
} from './evm/userOp';
import {
  decodeSafeExec,
  packedSignatureCount,
  SAFE_HIDDEN_GRANT_RISK,
  safeDelegatecallRisks,
  safeGasRefundRisks,
  safeMissingSignatureRisks,
  type SafeDecoded,
  type SafeOperation,
  type SafeVariant,
} from './evm/safe';
import {
  decodeSafeChange,
  describeSafeChange,
  safeChangeRisks,
  type SafeChangeAction,
  type SafeChangeDecoded,
} from './evm/safeChange';
import {
  UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK,
  decodeUniversalRouter,
  isExternalRecipient,
  type UniversalRouterCommandKind,
  type UniversalRouterDecoded,
  type UniversalRouterVariant,
} from './evm/universalRouter';
import {
  COWSWAP_HIDDEN_GRANT_RISK,
  decodeCowswap,
  type CowswapBalanceKind,
  type CowswapDecoded,
  type CowswapInteractionStage,
  type CowswapOrderKind,
  type CowswapSigningScheme,
  type CowswapVariant,
} from './evm/cowswap';
import {
  ONEINCH_HIDDEN_GRANT_RISK,
  decodeOneInch,
  type OneInchDecoded,
  type OneInchVariant,
} from './evm/oneInch';
import {
  ZEROEX_HIDDEN_GRANT_RISK,
  decodeZeroEx,
  type ZeroExDecoded,
  type ZeroExSignatureKind,
  type ZeroExVariant,
} from './evm/zeroEx';
import {
  SEAPORT_HIDDEN_GRANT_RISK,
  decodeSeaport,
  isSeaportNamedRecipient,
  type SeaportBasicRoute,
  type SeaportDecoded,
  type SeaportItemKind,
  type SeaportOfferItem,
  type SeaportOrderKind,
  type SeaportSide,
  type SeaportVariant,
} from './evm/seaport';
import {
  LOOKSRARE_HIDDEN_GRANT_RISK,
  decodeLooksRare,
  isLooksRareNamedAddress,
  type LooksRareCollectionKind,
  type LooksRareDecoded,
  type LooksRareMerklePositionKind,
  type LooksRareQuoteKind,
  type LooksRareStrategyKind,
  type LooksRareVariant,
} from './evm/looksrare';
import {
  BLUR_HIDDEN_GRANT_RISK,
  decodeBlur,
  isBlurNamedAddress,
  type BlurDecoded,
  type BlurSideKind,
  type BlurSignatureVersionKind,
  type BlurVariant,
} from './evm/blur';
import {
  SUDOSWAP_ZERO_MIN_OUTPUT_RISK,
  decodeSudoswap,
  isSudoswapNamedAddress,
  sudoswapAcceptsZeroOutput,
  type SudoswapDecoded,
  type SudoswapDirection,
  type SudoswapVariant,
} from './evm/sudoswap';
import {
  UNISWAP_V2_ZERO_MIN_OUTPUT_RISK,
  decodeUniswapV2,
  isUniswapV2NamedAddress,
  uniswapV2AcceptsZeroOutput,
  type UniswapV2Action,
  type UniswapV2Decoded,
  type UniswapV2Side,
  type UniswapV2Variant,
} from './evm/uniswapV2';
import {
  UNISWAP_V3_ZERO_MIN_OUTPUT_RISK,
  decodeUniswapV3,
  isUniswapV3NamedAddress,
  uniswapV3AcceptsZeroOutput,
  type UniswapV3AbiFamily,
  type UniswapV3Action,
  type UniswapV3Decoded,
  type UniswapV3Side,
  type UniswapV3Variant,
} from './evm/uniswapV3';
import {
  EIP7702_BROAD_DELEGATE_RISK,
  EIP7702_DELEGATION_RISK,
  hasEip7702BroadDelegate,
  hasEip7702Delegation,
  parseEip7702,
  type Eip7702Decoded,
} from './evm/eip7702';
import {
  decodeErc20IncreaseAllowance,
  decodeErc20DecreaseAllowance,
} from './evm/allowance';
import {
  decodeErc721SetApprovalForAll,
  ERC721_APPROVE_ALL_RISK,
  erc721ApproveAllRisks,
} from './evm/erc721';
import { erc1155ApproveAllRisks } from './evm/erc1155';
import { decodeCommonAbi, type AbiDecodedArg, type AbiStandard } from './evm/abi';
import { extractDataAndChainIdFromRawTx, type ParsedRawTx } from './evm/rawtx';
import { nativeValueCallRisks } from './evm/nativeValue';
import { isZeroAddress } from './evm/hex';
import {
  normalizeAddressKey,
  phishingSpenderRisks,
  type PhishingEntry,
} from './evm/phishing';
import {
  classifyAddressKind,
  eoaApprovalRisks,
  type AddressKind,
  type AddressKindHints,
} from './evm/addressKind';
import {
  formatAddressLabel,
  lookupAddressLabel,
  type AddressLabel,
  type CatalogEntry,
} from './evm/catalog';
import {
  blocklistedSpenderRisks,
  isAllowlisted,
  type AddressLists,
} from './config';
import {
  BURN_TO_ZERO_ADDRESS_RISK,
  UNLIMITED_APPROVAL_RISK,
  describeRisks,
  highestSeverity,
  type RiskDetail,
  type RiskSeverity,
} from './risks';
import {
  CALLER_ACCOUNT,
  emptySimulation,
  simulateCalldata,
  type AllowanceDelta,
  type SimOptions,
  type SimulationSnapshot,
} from './sim';
import {
  parseSolanaTxSkeleton,
  type SolanaTxSkeleton,
} from './solana/skeleton';
import {
  associatedTokenAccountRisks,
  detectAssociatedTokenAccounts,
  type SolanaAtaInstruction,
} from './solana/ata';
import {
  detectSplTokenInstructions,
  isUnlimitedSplApproval,
  splTokenRisks,
  type SolanaSplInstruction,
} from './solana/splToken';
import {
  detectSystemInstructions,
  formatSystemLine,
  systemRisks,
  type SolanaSystemInstruction,
} from './solana/system';
import {
  detectSuspiciousCpi,
  suspiciousCpiRisks,
  type SolanaCpiHit,
} from './solana/cpi';
import {
  decodeTypedData,
  isTypedDataInput,
  typedDataRisks,
  type TypedDataDecoded,
  type TypedDataGrantKind,
  type TypedDataKind,
  type TypedDataPayment,
} from './evm/typedData';
import type { SuspiciousProgramEntry } from './solana/programs';
import {
  formatUncheckedLine,
  nestedParts,
  withCoverage,
  type UncheckedCall,
} from './coverage';
import {
  formatListedAddressLine,
  withListedAddresses,
  type ListedAddress,
} from './listedAddresses';
import { formatLiveCallLine, type LiveCallResult } from './evm/liveCall';
import {
  createDecoderRegistry,
  defineChainDecoder,
  type ChainDecoderPlugin,
  type DecoderRegistry,
} from './plugins';

export type ReportOptions = SimOptions & {
  /** Override the built-in phishing index. */
  phishingIndex?: ReadonlyMap<string, PhishingEntry>;
  /** Override the default known-contract map used for spender classification. */
  addressKinds?: ReadonlyMap<string, AddressKind>;
  /** `eth_getCode` results keyed by address; empty/`0x` marks an EOA. */
  bytecodeByAddress?: ReadonlyMap<string, string>;
  /** User allow/block lists (see `loadAddressLists`). */
  lists?: AddressLists;
  /** Override the built-in Solana suspicious-program index. */
  suspiciousPrograms?: ReadonlyMap<string, SuspiciousProgramEntry>;
  /** Override the built-in EVM + Solana decoder registry. */
  decoders?: DecoderRegistry<JsonReport>;
  /** Override the built-in router / bridge / token label catalog. */
  catalog?: ReadonlyMap<string, CatalogEntry>;
};

function kindHintsFor(
  address: string,
  options?: ReportOptions
): AddressKindHints {
  const key = normalizeAddressKey(address);
  const bytecode =
    key && options?.bytecodeByAddress
      ? options.bytecodeByAddress.get(key) ??
        options.bytecodeByAddress.get(address)
      : undefined;
  return {
    bytecode,
    known: options?.addressKinds,
  };
}

function spenderKindFor(
  address: string,
  options?: ReportOptions
): AddressKind {
  return classifyAddressKind(address, kindHintsFor(address, options));
}

function labelFor(
  address: string | null | undefined,
  options?: ReportOptions
): AddressLabel | null {
  return lookupAddressLabel(address, options?.catalog);
}

/**
 * Risks for an allowance/operator *grant*.
 * Revocations (zero amount, false approved) are not flagged.
 */
function approvalGrantRisks(
  spender: string,
  granted: boolean,
  options?: ReportOptions
): string[] {
  if (!granted) return [];
  // The allow list only skips the EOA heuristic. Block-list and phishing
  // hits are always reported, even for an allow-listed address.
  const trusted = isAllowlisted(spender, options?.lists);
  return [
    ...blocklistedSpenderRisks(spender, options?.lists),
    ...phishingSpenderRisks(spender, options?.phishingIndex),
    ...(trusted
      ? []
      : eoaApprovalRisks(spender, kindHintsFor(spender, options))),
  ];
}

type ReportMeta = {
  risks: string[];
  riskDetails: RiskDetail[];
  /** Highest severity among `risks`, or `info` when the list is empty. */
  severity: RiskSeverity;
  /** Nested calls no rule looked at. Empty when everything was decoded. */
  unchecked: UncheckedCall[];
  /** Addresses on the block or phishing list, wherever they sit in the tx. */
  listedAddresses: ListedAddress[];
  simulation: SimulationSnapshot;
  /** Present only when a live `eth_call` was requested with `--rpc`. */
  liveCall?: LiveCallResult;
};

export type LooksRareTakerReport = {
  recipient: string;
  recipientKind: AddressKind;
  recipientLabel: AddressLabel | null;
  additionalParameters: string;
  itemId: string | null;
  additionalReport: JsonReport | null;
  additionalDepthLimited: boolean;
};

export type LooksRareMakerReport = {
  quoteType: number;
  quoteKind: LooksRareQuoteKind;
  globalNonce: string;
  subsetNonce: string;
  orderNonce: string;
  strategyId: string;
  strategyKind: LooksRareStrategyKind;
  collectionType: number;
  collectionKind: LooksRareCollectionKind;
  collection: string;
  collectionLabel: AddressLabel | null;
  currency: string;
  currencyLabel: AddressLabel | null;
  signer: string;
  signerKind: AddressKind;
  signerLabel: AddressLabel | null;
  startTime: string;
  endTime: string;
  price: string;
  itemIds: string[];
  amounts: string[];
  additionalParameters: string;
  additionalReport: JsonReport | null;
  additionalDepthLimited: boolean;
};

export type LooksRareMerkleNodeReport = {
  value: string;
  position: number;
  positionKind: LooksRareMerklePositionKind;
};

export type LooksRareFillReport = {
  index: number;
  taker: LooksRareTakerReport;
  maker: LooksRareMakerReport;
  makerSignature: string;
  merkleRoot: string;
  merkleProof: LooksRareMerkleNodeReport[];
};

export type BlurFeeReport = {
  rate: number;
  recipient: string;
  recipientKind: AddressKind;
  recipientLabel: AddressLabel | null;
};

export type BlurOrderReport = {
  trader: string;
  traderKind: AddressKind;
  traderLabel: AddressLabel | null;
  side: number;
  sideKind: BlurSideKind;
  matchingPolicy: string;
  matchingPolicyLabel: AddressLabel | null;
  collection: string;
  collectionLabel: AddressLabel | null;
  tokenId: string;
  amount: string;
  paymentToken: string;
  paymentTokenLabel: AddressLabel | null;
  price: string;
  listingTime: string;
  expirationTime: string;
  fees: BlurFeeReport[];
  salt: string;
  extraParams: string;
  extraParamsReport: JsonReport | null;
  extraParamsDepthLimited: boolean;
};

export type BlurInputReport = {
  role: 'sell' | 'buy';
  order: BlurOrderReport;
  v: number;
  r: string;
  s: string;
  extraSignature: string;
  extraSignatureReport: JsonReport | null;
  extraSignatureDepthLimited: boolean;
  signatureVersion: number;
  signatureVersionKind: BlurSignatureVersionKind;
  blockNumber: string;
};

export type SudoswapAddressReport = {
  address: string;
  kind: AddressKind;
  label: AddressLabel | null;
};

export type SudoswapSwapReport = {
  pair: string;
  pairKind: AddressKind;
  pairLabel: AddressLabel | null;
  nftIds: string[];
  numItems: string | null;
  maxCost: string | null;
  minOutput: string | null;
};

export type UniswapV2TokenReport = {
  address: string;
  kind: AddressKind;
  label: AddressLabel | null;
};

export type UniswapV3TokenReport = {
  address: string;
  kind: AddressKind;
  label: AddressLabel | null;
};

export type TypedDataGrantReport = {
  kind: TypedDataGrantKind;
  token: string | null;
  tokenLabel: AddressLabel | null;
  spender: string;
  spenderKind: AddressKind;
  spenderLabel: AddressLabel | null;
  amount: string;
  tokenId: string | null;
  expiration: string | null;
  deadline: string;
  isUnlimited: boolean;
  hasNoExpiry: boolean;
};

export type TypedDataPaymentReport = {
  token: string | null;
  tokenLabel: AddressLabel | null;
  from: string;
  to: string;
  toKind: AddressKind;
  toLabel: AddressLabel | null;
  amount: string;
  validAfter: string;
  validBefore: string;
  submitter: TypedDataPayment['submitter'];
};

export type TypedDataOrderReport = {
  path: string;
  offerer: string;
  zone: string;
  offer: SeaportOfferReport[];
  consideration: SeaportConsiderationReport[];
  startTime: string;
  endTime: string;
  paysOfferer: boolean;
};

export type JsonReport =
  | (ReportMeta & {
      type: 'erc20_approve';
      payload: {
        spender: string;
        amount: string;
        isUnlimitedApproval: boolean;
        spenderKind: AddressKind;
        spenderLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'erc721_approve';
      payload: {
        operator: string;
        tokenId: string;
        collection: string | null;
        classifiedBy: 'nft_catalog' | 'token_id';
        operatorKind: AddressKind;
        operatorLabel: AddressLabel | null;
        collectionKind: AddressKind | null;
        collectionLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'erc20_permit';
      payload: {
        variant: PermitVariant;
        owner: string;
        spender: string;
        value: string;
        deadline: string;
        nonce: string | null;
        allowed: boolean | null;
        isUnlimitedPermit: boolean;
        hasNoExpiry: boolean;
        spenderKind: AddressKind;
        spenderLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'permit2';
      payload: {
        variant: Permit2Variant;
        owner: string | null;
        spender: string | null;
        token: string;
        amount: string;
        expiration: string | null;
        deadline: string | null;
        nonce: string | null;
        to: string | null;
        requestedAmount: string | null;
        allowances: {
          token: string;
          amount: string;
          expiration: string;
          nonce: string | null;
        }[];
        isUnlimited: boolean;
        hasNoExpiry: boolean;
        spenderKind: AddressKind | null;
        spenderLabel: AddressLabel | null;
        toLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'typed_data';
      payload: {
        kind: TypedDataKind;
        primaryType: string;
        typeString: string;
        domain: {
          name: string | null;
          version: string | null;
          chainId: string | null;
          verifyingContract: string | null;
          salt: string | null;
          contractLabel: AddressLabel | null;
        };
        digest: string;
        owner: string | null;
        grants: TypedDataGrantReport[];
        orders: TypedDataOrderReport[];
        payment: TypedDataPaymentReport | null;
        /** A `safe_exec` report for the transaction in a `SafeTx`. */
        safeTx: JsonReport | null;
        witnessType: string | null;
        unsignedFields: string[];
      };
    })
  | (ReportMeta & {
      type: 'multicall';
      payload: {
        variant: MulticallVariant;
        signature: string;
        forwardsAsContract: boolean;
        deadline: string | null;
        previousBlockhash: string | null;
        totalValue: string;
        calls: MulticallCallReport[];
      };
    })
  | (ReportMeta & {
      type: 'erc4337_userop';
      payload: {
        version: UserOpVersion;
        beneficiary: string;
        ops: UserOpReport[];
      };
    })
  | (ReportMeta & {
      type: 'safe_exec';
      payload: {
        variant: SafeVariant;
        signature: string;
        to: string;
        value: string;
        data: string;
        operation: SafeOperation;
        safeTxGas: string | null;
        baseGas: string | null;
        gasPrice: string | null;
        gasToken: string | null;
        refundReceiver: string | null;
        signatures: string | null;
        signatureCount: number | null;
        targetKind: AddressKind;
        targetLabel: AddressLabel | null;
        innerReport: JsonReport | null;
        depthLimited: boolean;
      };
    })
  | (ReportMeta & {
      type: 'safe_change';
      payload: {
        action: SafeChangeAction;
        signature: string;
        /** The Safe being changed, when the call target is known. */
        safe: string | null;
        /** The address that gains a role. */
        added: string | null;
        addedKind: AddressKind | null;
        addedLabel: AddressLabel | null;
        /** The address that loses its role. */
        removed: string | null;
        /** Signatures needed afterwards, when the call sets it. */
        threshold: string | null;
      };
    })
  | (ReportMeta & {
      type: 'universal_router';
      payload: {
        variant: UniversalRouterVariant;
        signature: string;
        deadline: string | null;
        commands: UniversalRouterCommandReport[];
      };
    })
  | (ReportMeta & {
      type: 'cowswap';
      payload: {
        variant: CowswapVariant;
        signature: string;
        tokens: string[];
        tokenLabels: (AddressLabel | null)[];
        clearingPrices: string[];
        trades: CowswapTradeReport[];
        interactions: CowswapInteractionReport[];
        orderUid: string | null;
        signed: boolean | null;
      };
    })
  | (ReportMeta & {
      type: 'oneinch';
      payload: {
        variant: OneInchVariant;
        signature: string;
        executor: string | null;
        srcToken: string | null;
        dstToken: string | null;
        srcReceiver: string | null;
        dstReceiver: string | null;
        recipient: string | null;
        clipperExchange: string | null;
        amount: string | null;
        minReturn: string | null;
        flags: string | null;
        partialFill: boolean | null;
        requiresExtraEth: boolean | null;
        shouldClaim: boolean | null;
        srcIsEth: boolean;
        dstIsEth: boolean;
        pools: string[];
        poolAddresses: string[];
        goodUntil: string | null;
        clipperR: string | null;
        clipperVs: string | null;
        permit: string;
        executorData: string;
        executorKind: AddressKind | null;
        executorLabel: AddressLabel | null;
        srcTokenLabel: AddressLabel | null;
        dstTokenLabel: AddressLabel | null;
        srcReceiverKind: AddressKind | null;
        srcReceiverLabel: AddressLabel | null;
        dstReceiverKind: AddressKind | null;
        dstReceiverLabel: AddressLabel | null;
        recipientKind: AddressKind | null;
        recipientLabel: AddressLabel | null;
        clipperExchangeKind: AddressKind | null;
        clipperExchangeLabel: AddressLabel | null;
        permitReport: JsonReport | null;
        executorReport: JsonReport | null;
        permitDepthLimited: boolean;
        executorDepthLimited: boolean;
      };
    })
  | (ReportMeta & {
      type: 'zeroex';
      payload: {
        variant: ZeroExVariant;
        signature: string;
        inputToken: string | null;
        outputToken: string | null;
        inputTokenAmount: string | null;
        minOutputTokenAmount: string | null;
        inputIsEth: boolean;
        outputIsEth: boolean;
        transformations: ZeroExTransformationReport[];
        signer: string | null;
        sender: string | null;
        minGasPrice: string | null;
        maxGasPrice: string | null;
        expirationTimeSeconds: string | null;
        salt: string | null;
        callData: string;
        value: string | null;
        feeToken: string | null;
        feeAmount: string | null;
        fees: ZeroExFeeReport[];
        makerToken: string | null;
        takerToken: string | null;
        makerAmount: string | null;
        takerAmount: string | null;
        takerTokenFeeAmount: string | null;
        maker: string | null;
        taker: string | null;
        txOrigin: string | null;
        feeRecipient: string | null;
        pool: string | null;
        expiry: string | null;
        expiryAndNonce: string | null;
        takerTokenFillAmount: string | null;
        signatureType: number | null;
        signatureKind: ZeroExSignatureKind | null;
        signatureV: number | null;
        signatureR: string | null;
        signatureS: string | null;
        inputTokenLabel: AddressLabel | null;
        outputTokenLabel: AddressLabel | null;
        signerKind: AddressKind | null;
        signerLabel: AddressLabel | null;
        senderKind: AddressKind | null;
        senderLabel: AddressLabel | null;
        feeTokenLabel: AddressLabel | null;
        makerKind: AddressKind | null;
        makerLabel: AddressLabel | null;
        takerKind: AddressKind | null;
        takerLabel: AddressLabel | null;
        txOriginKind: AddressKind | null;
        txOriginLabel: AddressLabel | null;
        feeRecipientKind: AddressKind | null;
        feeRecipientLabel: AddressLabel | null;
        callReport: JsonReport | null;
        callDepthLimited: boolean;
      };
    })
  | (ReportMeta & {
      type: 'seaport';
      payload: {
        variant: SeaportVariant;
        signature: string;
        offerer: string;
        zone: string;
        offer: SeaportOfferReport[];
        consideration: SeaportConsiderationReport[];
        orderType: number;
        orderKind: SeaportOrderKind;
        startTime: string;
        endTime: string;
        zoneHash: string;
        salt: string;
        conduitKey: string;
        totalOriginalConsiderationItems: number;
        fulfillerConduitKey: string | null;
        orderSignature: string;
        numerator: string | null;
        denominator: string | null;
        extraData: string;
        recipient: string | null;
        basicOrderType: number | null;
        basicRoute: SeaportBasicRoute | null;
        additionalRecipients: SeaportAdditionalRecipientReport[];
        criteriaResolvers: SeaportCriteriaResolverReport[];
        offererKind: AddressKind;
        offererLabel: AddressLabel | null;
        zoneKind: AddressKind;
        zoneLabel: AddressLabel | null;
        recipientKind: AddressKind | null;
        recipientLabel: AddressLabel | null;
        extraReport: JsonReport | null;
        extraDepthLimited: boolean;
      };
    })
  | (ReportMeta & {
      type: 'looksrare';
      payload: {
        variant: LooksRareVariant;
        signature: string;
        fills: LooksRareFillReport[];
        affiliate: string;
        affiliateKind: AddressKind;
        affiliateLabel: AddressLabel | null;
        isAtomic: boolean | null;
      };
    })
  | (ReportMeta & {
      type: 'blur';
      payload: {
        variant: BlurVariant;
        signature: string;
        sell: BlurInputReport;
        buy: BlurInputReport;
      };
    })
  | (ReportMeta & {
      type: 'sudoswap';
      payload: {
        variant: SudoswapVariant;
        signature: string;
        direction: SudoswapDirection;
        swaps: SudoswapSwapReport[];
        ethRecipient: SudoswapAddressReport | null;
        nftRecipient: SudoswapAddressReport | null;
        tokenRecipient: SudoswapAddressReport | null;
        inputAmount: string | null;
        minOutput: string | null;
        deadline: string;
      };
    })
  | (ReportMeta & {
      type: 'uniswap_v2';
      payload: {
        variant: UniswapV2Variant;
        signature: string;
        action: UniswapV2Action;
        side: UniswapV2Side | null;
        tokenInIsEth: boolean;
        tokenOutIsEth: boolean;
        supportsFeeOnTransfer: boolean;
        usesPermit: boolean;
        amountIn: string | null;
        amountOutMin: string | null;
        amountOut: string | null;
        amountInMax: string | null;
        path: UniswapV2TokenReport[];
        tokenA: UniswapV2TokenReport | null;
        tokenB: UniswapV2TokenReport | null;
        amountADesired: string | null;
        amountBDesired: string | null;
        amountAMin: string | null;
        amountBMin: string | null;
        liquidity: string | null;
        approveMax: boolean | null;
        to: string;
        toKind: AddressKind;
        toLabel: AddressLabel | null;
        deadline: string;
      };
    })
  | (ReportMeta & {
      type: 'uniswap_v3';
      payload: {
        variant: UniswapV3Variant;
        signature: string;
        abiFamily: UniswapV3AbiFamily;
        action: UniswapV3Action;
        side: UniswapV3Side | null;
        isSingle: boolean;
        tokenIn: UniswapV3TokenReport | null;
        tokenOut: UniswapV3TokenReport | null;
        path: UniswapV3TokenReport[];
        fees: string[];
        amountIn: string | null;
        amountOutMin: string | null;
        amountOut: string | null;
        amountInMax: string | null;
        sqrtPriceLimitX96: string | null;
        recipient: string;
        recipientKind: AddressKind;
        recipientLabel: AddressLabel | null;
        deadline: string | null;
        token: UniswapV3TokenReport | null;
        feeBips: string | null;
        feeRecipient: string | null;
        feeRecipientKind: AddressKind | null;
        feeRecipientLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'eip7702';
      payload: {
        chainId: string;
        nonce: string;
        to: string | null;
        value: string;
        data: string;
        authorizations: {
          chainId: string;
          address: string;
          nonce: string;
          yParity: string;
          r: string;
          s: string;
          isAnyChain: boolean;
          isRevocation: boolean;
          delegateKind: AddressKind;
          delegateLabel: AddressLabel | null;
        }[];
        innerReport: JsonReport | null;
      };
    })
  | (ReportMeta & {
      type: 'native_transfer';
      payload: {
        txType: ParsedRawTx['txType'];
        chainId: string | null;
        /** Recipient, or null when the tx creates a contract. */
        to: string | null;
        /** Native value in wei. */
        value: string;
        recipientKind: AddressKind | null;
        recipientLabel: AddressLabel | null;
        isToZeroAddress: boolean;
      };
    })
  | (ReportMeta & {
      type: 'unknown_call';
      payload: {
        txType: ParsedRawTx['txType'];
        chainId: string | null;
        /** Contract being called, or null when the tx creates one. */
        to: string | null;
        /** Native value in wei. */
        value: string;
        /** First four bytes of the calldata; null for a contract creation. */
        selector: string | null;
        data: string;
        targetKind: AddressKind | null;
        targetLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'erc20_transfer';
      payload: {
        to: string;
        amount: string;
        isToZeroAddress: boolean;
        toLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'erc20_increaseAllowance';
      payload: {
        spender: string;
        amountDelta: string;
        spenderKind: AddressKind;
        spenderLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'erc20_decreaseAllowance';
      payload: {
        spender: string;
        amountDelta: string;
        spenderKind: AddressKind;
        spenderLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'nft_setApprovalForAll';
      payload: {
        operator: string;
        approved: boolean;
        isApproveAll: boolean;
        standards: ['erc721', 'erc1155'];
        operatorKind: AddressKind;
        operatorLabel: AddressLabel | null;
      };
    })
  | (ReportMeta & {
      type: 'abi_call';
      payload: {
        functionName: string;
        signature: string;
        selector: string;
        standards: AbiStandard[];
        args: AbiDecodedArg[];
      };
    })
  | (ReportMeta & {
      type: 'solana_tx';
      payload: SolanaTxSkeleton & {
        associatedTokenAccounts: SolanaAtaInstruction[];
        splTokenInstructions: SolanaSplInstruction[];
        systemInstructions: SolanaSystemInstruction[];
        suspiciousCpi: SolanaCpiHit[];
      };
    })
  | (ReportMeta & {
      type: 'plugin_decode';
      payload: {
        pluginId: string;
        chain: string;
        summary: string;
        fields: Record<string, string | number | boolean | null>;
      };
    });

/** One inner call recovered from account `execute` / `executeBatch`. */
export type UserOpCallReport = {
  target: string | null;
  value: string;
  data: string;
  report: JsonReport | null;
  /** True when the call is nested past the depth limit. */
  depthLimited: boolean;
};

/** One UserOperation inside an EntryPoint `handleOps` report. */
export type UserOpReport = {
  sender: string;
  nonce: string;
  initCode: string;
  callData: string;
  callGasLimit: string;
  verificationGasLimit: string;
  preVerificationGas: string;
  maxFeePerGas: string;
  maxPriorityFeePerGas: string;
  paymasterAndData: string;
  paymaster: string | null;
  signature: string;
  calls: UserOpCallReport[];
};

/** One CowSwap trade recovered from GPv2Settlement `settle`. */
export type CowswapTradeReport = {
  index: number;
  sellTokenIndex: number;
  buyTokenIndex: number;
  sellToken: string | null;
  buyToken: string | null;
  receiver: string;
  receiverIsOwner: boolean;
  sellAmount: string;
  buyAmount: string;
  validTo: string;
  appData: string;
  feeAmount: string;
  flags: string;
  executedAmount: string;
  signature: string;
  kind: CowswapOrderKind;
  partiallyFillable: boolean;
  sellTokenBalance: CowswapBalanceKind;
  buyTokenBalance: CowswapBalanceKind;
  signingScheme: CowswapSigningScheme;
  sellTokenLabel: AddressLabel | null;
  buyTokenLabel: AddressLabel | null;
  receiverKind: AddressKind | null;
  receiverLabel: AddressLabel | null;
};

/** One CowSwap interaction with its nested inner report. */
export type CowswapInteractionReport = {
  index: number;
  stage: CowswapInteractionStage;
  stageIndex: number;
  target: string;
  value: string;
  data: string;
  targetKind: AddressKind;
  targetLabel: AddressLabel | null;
  innerReport: JsonReport | null;
  depthLimited: boolean;
};

/** One Universal Router command with its nested Permit2 or sub-plan report. */
export type UniversalRouterCommandReport = {
  index: number;
  command: number;
  kind: UniversalRouterCommandKind;
  allowRevert: boolean;
  input: string;
  recipient: string | null;
  token: string | null;
  amount: string | null;
  amountMin: string | null;
  payerIsUser: boolean | null;
  spender: string | null;
  recipientKind: AddressKind | null;
  recipientLabel: AddressLabel | null;
  spenderKind: AddressKind | null;
  spenderLabel: AddressLabel | null;
  innerReport: JsonReport | null;
  depthLimited: boolean;
};

/** One 0x `transformERC20` step with its nested inner report. */
export type ZeroExTransformationReport = {
  index: number;
  deploymentNonce: number;
  data: string;
  innerReport: JsonReport | null;
  depthLimited: boolean;
};

/** One 0x meta-transaction V2 fee. */
export type ZeroExFeeReport = {
  index: number;
  recipient: string;
  amount: string;
  recipientKind: AddressKind;
  recipientLabel: AddressLabel | null;
};

/** One Seaport offer item. */
export type SeaportOfferReport = {
  index: number;
  itemType: number;
  itemKind: SeaportItemKind;
  token: string;
  identifier: string;
  startAmount: string;
  endAmount: string;
  tokenLabel: AddressLabel | null;
};

/** One Seaport consideration item, including its recipient. */
export type SeaportConsiderationReport = SeaportOfferReport & {
  recipient: string;
  recipientKind: AddressKind;
  recipientLabel: AddressLabel | null;
};

/** One extra payout on a Seaport basic order. */
export type SeaportAdditionalRecipientReport = {
  index: number;
  amount: string;
  recipient: string;
  recipientKind: AddressKind;
  recipientLabel: AddressLabel | null;
};

/** One Seaport criteria resolver for a partial/criteria fill. */
export type SeaportCriteriaResolverReport = {
  index: number;
  orderIndex: string;
  side: SeaportSide;
  itemIndex: string;
  identifier: string;
  criteriaProof: string[];
};

/** One inner call of a `multicall` report with its own nested report. */
export type MulticallCallReport = {
  index: number;
  target: string | null;
  allowFailure: boolean | null;
  value: string | null;
  /** First four bytes of the inner calldata, or null when shorter. */
  selector: string | null;
  data: string;
  /** How a Safe multiSend makes the call. Null for every other batch. */
  operation: SafeOperation | null;
  /** Report for the inner calldata, or null when nothing decodes it. */
  report: JsonReport | null;
  /** True when the inner call is a batch nested past the depth limit. */
  depthLimited: boolean;
};

/** The fields every report shares. The two lists are filled in afterwards. */
function metaFrom(risks: string[], simulation: SimulationSnapshot): ReportMeta {
  return {
    risks,
    riskDetails: describeRisks(risks),
    severity: highestSeverity(risks),
    unchecked: [],
    listedAddresses: [],
    simulation,
  };
}

function reportMeta(
  risks: string[],
  data: string,
  options?: ReportOptions
): ReportMeta {
  return metaFrom(
    risks,
    simulateCalldata(data, {
      from: options?.from,
      currentAllowance: options?.currentAllowance,
      to: options?.to,
      catalog: options?.catalog,
    }) ?? emptySimulation()
  );
}

/** Analyze an inner call as if it were sent to `to`, replacing any outer target. */
function withCallTarget(
  options: ReportOptions | undefined,
  to: string | null | undefined
): ReportOptions | undefined {
  if (!to) return options;
  return { ...options, to };
}

function stringifyNullable(value: bigint | null): string | null {
  return value == null ? null : value.toString();
}

function permit2GrantsValue(decoded: Permit2Decoded): boolean {
  if (decoded.isUnlimited || decoded.amount > 0n) return true;
  if ((decoded.requestedAmount ?? 0n) > 0n) return true;
  return decoded.allowances.some((item) => item.amount > 0n);
}

function permit2Risks(
  decoded: Permit2Decoded,
  options?: ReportOptions
): string[] {
  const risks: string[] = [];
  if (permit2UnlimitedApproval(decoded)) risks.push(UNLIMITED_APPROVAL_RISK);
  if (permit2UnlimitedPermit(decoded)) risks.push(UNLIMITED_PERMIT_RISK);
  risks.push(...permit2ExpiryRisks(decoded));
  if (decoded.spender) {
    risks.push(
      ...approvalGrantRisks(decoded.spender, permit2GrantsValue(decoded), options)
    );
  } else if (decoded.to && permit2GrantsValue(decoded)) {
    risks.push(
      ...blocklistedSpenderRisks(decoded.to, options?.lists),
      ...phishingSpenderRisks(decoded.to, options?.phishingIndex)
    );
  }
  return risks;
}

function permit2Payload(
  decoded: Permit2Decoded,
  options?: ReportOptions
): Extract<JsonReport, { type: 'permit2' }>['payload'] {
  return {
    variant: decoded.variant,
    owner: decoded.owner,
    spender: decoded.spender,
    token: decoded.token,
    amount: decoded.amount.toString(),
    expiration: stringifyNullable(decoded.expiration),
    deadline: stringifyNullable(decoded.deadline),
    nonce: stringifyNullable(decoded.nonce),
    to: decoded.to,
    requestedAmount: stringifyNullable(decoded.requestedAmount),
    allowances: decoded.allowances.map((item) => ({
      token: item.token,
      amount: item.amount.toString(),
      expiration: item.expiration.toString(),
      nonce: stringifyNullable(item.nonce),
    })),
    isUnlimited: decoded.isUnlimited,
    hasNoExpiry: decoded.hasNoExpiry,
    spenderKind: decoded.spender
      ? spenderKindFor(decoded.spender, options)
      : null,
    spenderLabel: labelFor(decoded.spender, options),
    toLabel: labelFor(decoded.to, options),
  };
}

/**
 * Canonical Multicall3 deployment (same address on most EVM chains). Inner
 * Multicall3 calls run with this contract as `msg.sender`, so the stub
 * simulation records their effects against it rather than the signer.
 */
export const MULTICALL3_ADDRESS = '0xca11bde05977b3631167028862be2a173976ca11';

/** True when the report grants an allowance, permit, or operator approval. */
function grantsAccess(report: JsonReport): boolean {
  switch (report.type) {
    case 'erc20_approve':
      return report.payload.amount !== '0';
    case 'erc721_approve':
      return !isZeroAddress(report.payload.operator);
    case 'erc20_permit':
      return report.payload.value !== '0' || report.payload.allowed === true;
    case 'permit2':
      return (
        report.payload.spender != null &&
        (report.payload.amount !== '0' ||
          report.payload.allowances.some((item) => item.amount !== '0'))
      );
    case 'erc20_increaseAllowance':
      return report.payload.amountDelta !== '0';
    case 'nft_setApprovalForAll':
      return report.payload.approved;
    default:
      return nestedParts(report).some(
        (part) => part.report != null && grantsAccess(part.report)
      );
  }
}

function isBatch(data: string): boolean {
  try {
    return decodeMulticall(data) != null;
  } catch {
    return true;
  }
}

function pushUnique(target: string[], items: readonly string[]): void {
  for (const item of items) {
    if (!target.includes(item)) target.push(item);
  }
}

function multicallReport(
  decoded: MulticallDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  // Router multicall delegatecalls into itself, so the signer stays the
  // owner. Multicall3 calls each target as itself. A known prior allowance
  // only describes one (owner, spender) pair, so it is not reused inside
  // a batch.
  const innerOptions: ReportOptions = {
    ...options,
    from: decoded.forwardsAsContract ? MULTICALL3_ADDRESS : options?.from,
    currentAllowance: undefined,
  };
  const risks: string[] = [];
  const simulation = emptySimulation();
  let batchedGrant = false;
  const calls = decoded.calls.map((call, index): MulticallCallReport => {
    if (call.operation === 'delegatecall' && call.target) {
      const { target: to, data, operation } = call;
      pushUnique(risks, delegatecallRisks({ to, data, operation }, options));
    }
    const hexBody = call.data.slice(2);
    const selector = hexBody.length >= 8 ? `0x${hexBody.slice(0, 8)}` : null;
    const tooDeep = depth + 1 >= MAX_MULTICALL_DEPTH && isBatch(call.data);
    let report: JsonReport | null = null;
    if (!tooDeep) {
      try {
        report = generateJsonReportAt(
          call.data,
          withCallTarget(innerOptions, call.target),
          depth + 1
        );
      } catch {
        report = null;
      }
    }
    if (report) {
      pushUnique(risks, report.risks);
      if (grantsAccess(report)) batchedGrant = true;
      simulation.balances.push(...report.simulation.balances);
      simulation.allowances.push(...report.simulation.allowances);
      simulation.operators.push(...report.simulation.operators);
      pushUnique(simulation.notes, report.simulation.notes);
    }
    return {
      index,
      target: call.target,
      allowFailure: call.allowFailure,
      value: call.value != null ? call.value.toString() : null,
      selector,
      data: call.data,
      operation: call.operation,
      report,
      depthLimited: tooDeep,
    };
  });
  if (batchedGrant) pushUnique(risks, [MULTICALL_BATCHED_GRANT_RISK]);
  if (decoded.forwardsAsContract) {
    pushUnique(simulation.notes, [
      'Multicall3 makes each inner call as itself, so approvals and transfers act on the Multicall3 contract unless a smart account executes the batch on your behalf.',
    ]);
  }
  return {
    type: 'multicall',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      forwardsAsContract: decoded.forwardsAsContract,
      deadline: stringifyNullable(decoded.deadline),
      previousBlockhash: decoded.previousBlockhash,
      totalValue: decoded.totalValue.toString(),
      calls,
    },
    ...metaFrom(risks, simulation),
  };
}

function mergeSimulation(
  into: SimulationSnapshot,
  from: SimulationSnapshot
): void {
  into.balances.push(...from.balances);
  into.allowances.push(...from.allowances);
  into.operators.push(...from.operators);
  pushUnique(into.notes, from.notes);
}

/** A contract that runs inside the Safe gets the checks of a spender. */
function delegatecallRisks(
  call: Pick<SafeDecoded, 'operation' | 'to' | 'data'>,
  options: ReportOptions | undefined
): string[] {
  const risks = safeDelegatecallRisks(call);
  return risks.length === 0
    ? []
    : [...risks, ...approvalGrantRisks(call.to, true, options)];
}

function safeExecReport(
  decoded: SafeDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  pushUnique(risks, safeMissingSignatureRisks(decoded));
  pushUnique(risks, safeGasRefundRisks(decoded));
  pushUnique(risks, delegatecallRisks(decoded, options));
  if (decoded.operation === 'call' && decoded.data === '0x' && decoded.value > 0n) {
    pushUnique(risks, [
      ...blocklistedSpenderRisks(decoded.to, options?.lists),
      ...phishingSpenderRisks(decoded.to, options?.phishingIndex),
    ]);
  }
  let innerReport: JsonReport | null = null;
  const tooDeep =
    decoded.data !== '0x' && depth + 1 >= MAX_MULTICALL_DEPTH;
  if (decoded.data !== '0x' && !tooDeep) {
    try {
      innerReport = generateJsonReportAt(
        decoded.data,
        withCallTarget(options, decoded.to),
        depth + 1
      );
    } catch {
      innerReport = null;
    }
  }
  if (innerReport) {
    pushUnique(risks, innerReport.risks);
    if (grantsAccess(innerReport)) {
      pushUnique(risks, [SAFE_HIDDEN_GRANT_RISK]);
    }
    pushUnique(risks, nativeValueCallRisks(innerReport.type, decoded.value));
    mergeSimulation(simulation, innerReport.simulation);
  }
  if (decoded.value > 0n) {
    pushUnique(simulation.notes, [nativeValueNote(decoded.value, decoded.to)]);
  }
  pushUnique(simulation.notes, [
    'Inner call runs as the Safe contract, not the owner who submitted execTransaction.',
  ]);
  return {
    type: 'safe_exec',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      to: decoded.to,
      value: decoded.value.toString(),
      data: decoded.data,
      operation: decoded.operation,
      safeTxGas: stringifyNullable(decoded.safeTxGas),
      baseGas: stringifyNullable(decoded.baseGas),
      gasPrice: stringifyNullable(decoded.gasPrice),
      gasToken: decoded.gasToken,
      refundReceiver: decoded.refundReceiver,
      signatures: decoded.signatures,
      signatureCount: packedSignatureCount(decoded.signatures),
      targetKind: spenderKindFor(decoded.to, options),
      targetLabel: labelFor(decoded.to, options),
      innerReport,
      depthLimited: tooDeep,
    },
    ...metaFrom(risks, simulation),
  };
}

function safeChangeReport(
  change: SafeChangeDecoded,
  options: ReportOptions | undefined
): JsonReport {
  const { added } = change;
  const risks = safeChangeRisks(
    change,
    added !== null && isAllowlisted(added, options?.lists)
  );
  const simulation = emptySimulation();
  simulation.notes.push(
    'No balance or allowance changes here. The call changes who can use the Safe later, and only works when the Safe calls itself.'
  );
  return {
    type: 'safe_change',
    payload: {
      action: change.action,
      signature: change.signature,
      safe: options?.to?.toLowerCase() ?? null,
      added,
      addedKind: added === null ? null : spenderKindFor(added, options),
      addedLabel: labelFor(added, options),
      removed: change.removed,
      threshold: stringifyNullable(change.threshold),
    },
    ...metaFrom(risks, simulation),
  };
}

function permit2ReportFromDecoded(
  decoded: Permit2Decoded,
  options: ReportOptions | undefined
): JsonReport {
  const risks = permit2Risks(decoded, options);
  const simulation = emptySimulation();
  if (decoded.spender) {
    simulation.allowances.push({
      owner: decoded.owner ?? (options?.from ? options.from : CALLER_ACCOUNT),
      spender: decoded.spender,
      mode: 'set',
      delta: null,
      newValue: decoded.amount.toString(),
      wouldRevert: false,
    });
    simulation.notes.push(
      'Permit2 permit inside a Universal Router plan sets the allowance from an off-chain signature; the token rejects it if the signature, nonce, or deadline is invalid.'
    );
  }
  return {
    type: 'permit2',
    payload: permit2Payload(decoded, options),
    ...metaFrom(risks, simulation),
  };
}

function universalRouterReport(
  decoded: UniversalRouterDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  const commands = decoded.commands.map((command): UniversalRouterCommandReport => {
    const tooDeep =
      command.nested != null && depth + 1 >= MAX_MULTICALL_DEPTH;
    let innerReport: JsonReport | null = null;
    if (command.permit2) {
      innerReport = permit2ReportFromDecoded(command.permit2, options);
    } else if (command.nested && !tooDeep) {
      innerReport = withCoverage(
        universalRouterReport(command.nested, options, depth + 1)
      );
    }
    if (innerReport) {
      pushUnique(risks, innerReport.risks);
      if (grantsAccess(innerReport)) {
        pushUnique(risks, [UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK]);
      }
      mergeSimulation(simulation, innerReport.simulation);
    }
    if (isExternalRecipient(command.recipient)) {
      pushUnique(risks, [
        ...blocklistedSpenderRisks(command.recipient, options?.lists),
        ...phishingSpenderRisks(command.recipient, options?.phishingIndex),
      ]);
    }
    return {
      index: command.index,
      command: command.command,
      kind: command.kind,
      allowRevert: command.allowRevert,
      input: command.input,
      recipient: command.recipient,
      token: command.token,
      amount: stringifyNullable(command.amount),
      amountMin: stringifyNullable(command.amountMin),
      payerIsUser: command.payerIsUser,
      spender: command.spender,
      recipientKind: command.recipient
        ? spenderKindFor(command.recipient, options)
        : null,
      recipientLabel: labelFor(command.recipient, options),
      spenderKind: command.spender
        ? spenderKindFor(command.spender, options)
        : null,
      spenderLabel: labelFor(command.spender, options),
      innerReport,
      depthLimited: tooDeep,
    };
  });
  pushUnique(simulation.notes, [
    'Universal Router runs each command in order as the router contract. Token pulls use Permit2 when payerIsUser is set.',
  ]);
  return {
    type: 'universal_router',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      deadline: stringifyNullable(decoded.deadline),
      commands,
    },
    ...metaFrom(risks, simulation),
  };
}

function cowswapReport(
  decoded: CowswapDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  const interactions = decoded.interactions.map((item): CowswapInteractionReport => {
    const tooDeep = item.data !== '0x' && depth + 1 >= MAX_MULTICALL_DEPTH;
    let innerReport: JsonReport | null = null;
    if (item.data !== '0x' && !tooDeep) {
      try {
        innerReport = generateJsonReportAt(
          item.data,
          withCallTarget(options, item.target),
          depth + 1
        );
      } catch {
        innerReport = null;
      }
    }
    if (innerReport) {
      pushUnique(risks, innerReport.risks);
      if (grantsAccess(innerReport)) {
        pushUnique(risks, [COWSWAP_HIDDEN_GRANT_RISK]);
      }
      mergeSimulation(simulation, innerReport.simulation);
    }
    pushUnique(risks, [
      ...blocklistedSpenderRisks(item.target, options?.lists),
      ...phishingSpenderRisks(item.target, options?.phishingIndex),
    ]);
    if (item.value > 0n) {
      if (innerReport) {
        pushUnique(risks, nativeValueCallRisks(innerReport.type, item.value));
      }
      pushUnique(simulation.notes, [nativeValueNote(item.value, item.target)]);
    }
    return {
      index: item.index,
      stage: item.stage,
      stageIndex: item.stageIndex,
      target: item.target,
      value: item.value.toString(),
      data: item.data,
      targetKind: spenderKindFor(item.target, options),
      targetLabel: labelFor(item.target, options),
      innerReport,
      depthLimited: tooDeep,
    };
  });
  const trades: CowswapTradeReport[] = decoded.trades.map((item) => {
    const sellToken = decoded.tokens[item.sellTokenIndex] ?? null;
    const buyToken = decoded.tokens[item.buyTokenIndex] ?? null;
    if (!item.receiverIsOwner) {
      pushUnique(risks, [
        ...blocklistedSpenderRisks(item.receiver, options?.lists),
        ...phishingSpenderRisks(item.receiver, options?.phishingIndex),
      ]);
    }
    return {
      index: item.index,
      sellTokenIndex: item.sellTokenIndex,
      buyTokenIndex: item.buyTokenIndex,
      sellToken,
      buyToken,
      receiver: item.receiver,
      receiverIsOwner: item.receiverIsOwner,
      sellAmount: item.sellAmount.toString(),
      buyAmount: item.buyAmount.toString(),
      validTo: String(item.validTo),
      appData: item.appData,
      feeAmount: item.feeAmount.toString(),
      flags: item.flags.toString(),
      executedAmount: item.executedAmount.toString(),
      signature: item.signature,
      kind: item.kind,
      partiallyFillable: item.partiallyFillable,
      sellTokenBalance: item.sellTokenBalance,
      buyTokenBalance: item.buyTokenBalance,
      signingScheme: item.signingScheme,
      sellTokenLabel: labelFor(sellToken, options),
      buyTokenLabel: labelFor(buyToken, options),
      receiverKind: item.receiverIsOwner
        ? null
        : spenderKindFor(item.receiver, options),
      receiverLabel: item.receiverIsOwner
        ? null
        : labelFor(item.receiver, options),
    };
  });
  if (decoded.variant === 'settle') {
    pushUnique(simulation.notes, [
      'Settle runs each interaction as the GPv2Settlement contract. Token movements go through the vault relayer, not the trader.',
    ]);
  } else if (decoded.variant === 'set_presignature') {
    pushUnique(simulation.notes, [
      'setPreSignature marks an order as signed on-chain so a solver can settle it without an ECDSA signature in the trade.',
    ]);
  } else {
    pushUnique(simulation.notes, [
      'invalidateOrder consumes the order UID so that order cannot be filled.',
    ]);
  }
  return {
    type: 'cowswap',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      tokens: decoded.tokens,
      tokenLabels: decoded.tokens.map((token) => labelFor(token, options)),
      clearingPrices: decoded.clearingPrices.map((price) => price.toString()),
      trades,
      interactions,
      orderUid: decoded.orderUid,
      signed: decoded.signed,
    },
    ...metaFrom(risks, simulation),
  };
}

function zeroExReport(
  decoded: ZeroExDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  const transformations = decoded.transformations.map(
    (item): ZeroExTransformationReport => {
      const nested = nestedCalldataReport(item.data, options, depth);
      if (nested.report) {
        pushUnique(risks, nested.report.risks);
        if (grantsAccess(nested.report)) {
          pushUnique(risks, [ZEROEX_HIDDEN_GRANT_RISK]);
        }
        mergeSimulation(simulation, nested.report.simulation);
      }
      return {
        index: item.index,
        deploymentNonce: item.deploymentNonce,
        data: item.data,
        innerReport: nested.report,
        depthLimited: nested.depthLimited,
      };
    }
  );
  const callNested = nestedCalldataReport(decoded.callData, options, depth);
  if (callNested.report) {
    pushUnique(risks, callNested.report.risks);
    if (grantsAccess(callNested.report)) {
      pushUnique(risks, [ZEROEX_HIDDEN_GRANT_RISK]);
    }
    mergeSimulation(simulation, callNested.report.simulation);
  }
  for (const address of [
    decoded.taker,
    decoded.sender,
    decoded.txOrigin,
    decoded.feeRecipient,
    ...decoded.fees.map((item) => item.recipient),
  ]) {
    if (!address) continue;
    pushUnique(risks, [
      ...blocklistedSpenderRisks(address, options?.lists),
      ...phishingSpenderRisks(address, options?.phishingIndex),
    ]);
  }
  if (decoded.variant === 'transform_erc20') {
    pushUnique(simulation.notes, [
      'transformERC20 runs each transformer in sequence inside the Exchange Proxy flash wallet, then returns the output token to the caller.',
    ]);
  } else if (
    decoded.variant === 'execute_meta_transaction' ||
    decoded.variant === 'execute_meta_transaction_v2'
  ) {
    pushUnique(simulation.notes, [
      'The Exchange Proxy executes the attached calldata on behalf of the named signer.',
    ]);
  } else if (decoded.variant === 'fill_limit_order') {
    pushUnique(simulation.notes, [
      'fillLimitOrder settles a signed limit order. Taker tokens move to the maker; maker tokens and any taker-token fee go to the caller and feeRecipient.',
    ]);
  } else if (decoded.variant === 'fill_rfq_order') {
    pushUnique(simulation.notes, [
      'fillRfqOrder settles a signed RFQ order for the named txOrigin.',
    ]);
  } else {
    pushUnique(simulation.notes, [
      'fillOtcOrder settles a signed OTC order packed with expiry and nonce.',
    ]);
  }
  const signer = labeledKind(decoded.signer, options);
  const sender = labeledKind(decoded.sender, options);
  const maker = labeledKind(decoded.maker, options);
  const taker = labeledKind(decoded.taker, options);
  const txOrigin = labeledKind(decoded.txOrigin, options);
  const feeRecipient = labeledKind(decoded.feeRecipient, options);
  const fees = decoded.fees.map((item): ZeroExFeeReport => {
    const labeled = labeledKind(item.recipient, options);
    return {
      index: item.index,
      recipient: item.recipient,
      amount: item.amount.toString(),
      recipientKind: labeled.kind ?? 'unknown',
      recipientLabel: labeled.label,
    };
  });
  return {
    type: 'zeroex',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      inputToken: decoded.inputToken,
      outputToken: decoded.outputToken,
      inputTokenAmount: stringifyNullable(decoded.inputTokenAmount),
      minOutputTokenAmount: stringifyNullable(decoded.minOutputTokenAmount),
      inputIsEth: decoded.inputIsEth,
      outputIsEth: decoded.outputIsEth,
      transformations,
      signer: decoded.signer,
      sender: decoded.sender,
      minGasPrice: stringifyNullable(decoded.minGasPrice),
      maxGasPrice: stringifyNullable(decoded.maxGasPrice),
      expirationTimeSeconds:
        decoded.expirationTimeSeconds == null
          ? null
          : String(decoded.expirationTimeSeconds),
      salt: stringifyNullable(decoded.salt),
      callData: decoded.callData,
      value: stringifyNullable(decoded.value),
      feeToken: decoded.feeToken,
      feeAmount: stringifyNullable(decoded.feeAmount),
      fees,
      makerToken: decoded.makerToken,
      takerToken: decoded.takerToken,
      makerAmount: stringifyNullable(decoded.makerAmount),
      takerAmount: stringifyNullable(decoded.takerAmount),
      takerTokenFeeAmount: stringifyNullable(decoded.takerTokenFeeAmount),
      maker: decoded.maker,
      taker: decoded.taker,
      txOrigin: decoded.txOrigin,
      feeRecipient: decoded.feeRecipient,
      pool: decoded.pool,
      expiry: decoded.expiry == null ? null : String(decoded.expiry),
      expiryAndNonce: stringifyNullable(decoded.expiryAndNonce),
      takerTokenFillAmount: stringifyNullable(decoded.takerTokenFillAmount),
      signatureType: decoded.signatureType,
      signatureKind: decoded.signatureKind,
      signatureV: decoded.signatureV,
      signatureR: decoded.signatureR,
      signatureS: decoded.signatureS,
      inputTokenLabel: labelFor(decoded.inputToken, options),
      outputTokenLabel: labelFor(decoded.outputToken, options),
      signerKind: signer.kind,
      signerLabel: signer.label,
      senderKind: sender.kind,
      senderLabel: sender.label,
      feeTokenLabel: labelFor(decoded.feeToken, options),
      makerKind: maker.kind,
      makerLabel: maker.label,
      takerKind: taker.kind,
      takerLabel: taker.label,
      txOriginKind: txOrigin.kind,
      txOriginLabel: txOrigin.label,
      feeRecipientKind: feeRecipient.kind,
      feeRecipientLabel: feeRecipient.label,
      callReport: callNested.report,
      callDepthLimited: callNested.depthLimited,
    },
    ...metaFrom(risks, simulation),
  };
}

function seaportReport(
  decoded: SeaportDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  const extraNested = nestedCalldataReport(decoded.extraData, options, depth);
  if (extraNested.report) {
    pushUnique(risks, extraNested.report.risks);
    if (grantsAccess(extraNested.report)) {
      pushUnique(risks, [SEAPORT_HIDDEN_GRANT_RISK]);
    }
    mergeSimulation(simulation, extraNested.report.simulation);
  }
  for (const address of [
    decoded.recipient,
    ...decoded.consideration.map((item) => item.recipient),
    ...decoded.additionalRecipients.map((item) => item.recipient),
  ]) {
    if (!isSeaportNamedRecipient(address)) continue;
    pushUnique(risks, [
      ...blocklistedSpenderRisks(address, options?.lists),
      ...phishingSpenderRisks(address, options?.phishingIndex),
    ]);
  }
  if (decoded.variant === 'fulfill_advanced_order') {
    pushUnique(simulation.notes, [
      'fulfillAdvancedOrder settles a signed Seaport order. Offer items leave the offerer; consideration items go to each named recipient. extraData is forwarded to the zone.',
    ]);
  } else if (
    decoded.variant === 'fulfill_basic_order' ||
    decoded.variant === 'fulfill_basic_order_efficient'
  ) {
    pushUnique(simulation.notes, [
      'fulfillBasicOrder settles a restricted Seaport listing or offer using the compact basic-order path.',
    ]);
  } else {
    pushUnique(simulation.notes, [
      'fulfillOrder settles a signed Seaport order. Offer items leave the offerer; consideration items go to each named recipient.',
    ]);
  }
  const offerer = labeledKind(decoded.offerer, options);
  const zone = labeledKind(decoded.zone, options);
  const recipient = labeledKind(decoded.recipient, options);
  const offer = decoded.offer.map(
    (item): SeaportOfferReport => ({
      index: item.index,
      itemType: item.itemType,
      itemKind: item.itemKind,
      token: item.token,
      identifier: item.identifier.toString(),
      startAmount: item.startAmount.toString(),
      endAmount: item.endAmount.toString(),
      tokenLabel: labelFor(item.token, options),
    })
  );
  const consideration = decoded.consideration.map(
    (item): SeaportConsiderationReport => {
      const labeled = labeledKind(item.recipient, options);
      return {
        index: item.index,
        itemType: item.itemType,
        itemKind: item.itemKind,
        token: item.token,
        identifier: item.identifier.toString(),
        startAmount: item.startAmount.toString(),
        endAmount: item.endAmount.toString(),
        tokenLabel: labelFor(item.token, options),
        recipient: item.recipient,
        recipientKind: labeled.kind ?? 'unknown',
        recipientLabel: labeled.label,
      };
    }
  );
  const additionalRecipients = decoded.additionalRecipients.map(
    (item): SeaportAdditionalRecipientReport => {
      const labeled = labeledKind(item.recipient, options);
      return {
        index: item.index,
        amount: item.amount.toString(),
        recipient: item.recipient,
        recipientKind: labeled.kind ?? 'unknown',
        recipientLabel: labeled.label,
      };
    }
  );
  const criteriaResolvers = decoded.criteriaResolvers.map(
    (item): SeaportCriteriaResolverReport => ({
      index: item.index,
      orderIndex: item.orderIndex.toString(),
      side: item.side,
      itemIndex: item.itemIndex.toString(),
      identifier: item.identifier.toString(),
      criteriaProof: item.criteriaProof,
    })
  );
  return {
    type: 'seaport',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      offerer: decoded.offerer,
      zone: decoded.zone,
      offer,
      consideration,
      orderType: decoded.orderType,
      orderKind: decoded.orderKind,
      startTime: decoded.startTime.toString(),
      endTime: decoded.endTime.toString(),
      zoneHash: decoded.zoneHash,
      salt: decoded.salt.toString(),
      conduitKey: decoded.conduitKey,
      totalOriginalConsiderationItems: decoded.totalOriginalConsiderationItems,
      fulfillerConduitKey: decoded.fulfillerConduitKey,
      orderSignature: decoded.orderSignature,
      numerator: stringifyNullable(decoded.numerator),
      denominator: stringifyNullable(decoded.denominator),
      extraData: decoded.extraData,
      recipient: decoded.recipient,
      basicOrderType: decoded.basicOrderType,
      basicRoute: decoded.basicRoute,
      additionalRecipients,
      criteriaResolvers,
      offererKind: offerer.kind ?? 'unknown',
      offererLabel: offerer.label,
      zoneKind: zone.kind ?? 'unknown',
      zoneLabel: zone.label,
      recipientKind: recipient.kind,
      recipientLabel: recipient.label,
      extraReport: extraNested.report,
      extraDepthLimited: extraNested.depthLimited,
    },
    ...metaFrom(risks, simulation),
  };
}

function looksrareReport(
  decoded: LooksRareDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  const fills: LooksRareFillReport[] = decoded.fills.map((fill) => {
    const takerNested = nestedCalldataReport(
      fill.taker.additionalParameters,
      options,
      depth
    );
    const makerNested = nestedCalldataReport(
      fill.maker.additionalParameters,
      options,
      depth
    );
    for (const nested of [takerNested, makerNested]) {
      if (nested.report) {
        pushUnique(risks, nested.report.risks);
        if (grantsAccess(nested.report)) {
          pushUnique(risks, [LOOKSRARE_HIDDEN_GRANT_RISK]);
        }
        mergeSimulation(simulation, nested.report.simulation);
      }
    }
    const recipient = labeledKind(fill.taker.recipient, options);
    const signer = labeledKind(fill.maker.signer, options);
    return {
      index: fill.index,
      taker: {
        recipient: fill.taker.recipient,
        recipientKind: recipient.kind ?? 'unknown',
        recipientLabel: recipient.label,
        additionalParameters: fill.taker.additionalParameters,
        itemId:
          fill.taker.itemId == null ? null : fill.taker.itemId.toString(),
        additionalReport: takerNested.report,
        additionalDepthLimited: takerNested.depthLimited,
      },
      maker: {
        quoteType: fill.maker.quoteType,
        quoteKind: fill.maker.quoteKind,
        globalNonce: fill.maker.globalNonce.toString(),
        subsetNonce: fill.maker.subsetNonce.toString(),
        orderNonce: fill.maker.orderNonce.toString(),
        strategyId: fill.maker.strategyId.toString(),
        strategyKind: fill.maker.strategyKind,
        collectionType: fill.maker.collectionType,
        collectionKind: fill.maker.collectionKind,
        collection: fill.maker.collection,
        collectionLabel: labelFor(fill.maker.collection, options),
        currency: fill.maker.currency,
        currencyLabel: labelFor(fill.maker.currency, options),
        signer: fill.maker.signer,
        signerKind: signer.kind ?? 'unknown',
        signerLabel: signer.label,
        startTime: fill.maker.startTime.toString(),
        endTime: fill.maker.endTime.toString(),
        price: fill.maker.price.toString(),
        itemIds: fill.maker.itemIds.map((id) => id.toString()),
        amounts: fill.maker.amounts.map((amount) => amount.toString()),
        additionalParameters: fill.maker.additionalParameters,
        additionalReport: makerNested.report,
        additionalDepthLimited: makerNested.depthLimited,
      },
      makerSignature: fill.makerSignature,
      merkleRoot: fill.merkleTree.root,
      merkleProof: fill.merkleTree.proof.map((node) => ({
        value: node.value,
        position: node.position,
        positionKind: node.positionKind,
      })),
    };
  });
  for (const address of [
    decoded.affiliate,
    ...decoded.fills.map((fill) => fill.taker.recipient),
  ]) {
    if (!isLooksRareNamedAddress(address)) continue;
    pushUnique(risks, [
      ...blocklistedSpenderRisks(address, options?.lists),
      ...phishingSpenderRisks(address, options?.phishingIndex),
    ]);
  }
  if (decoded.variant === 'execute_taker_ask') {
    pushUnique(simulation.notes, [
      'executeTakerAsk sells into a signed LooksRare maker bid. The taker recipient receives the proceeds.',
    ]);
  } else if (decoded.variant === 'execute_multiple_taker_bids') {
    pushUnique(simulation.notes, [
      'executeMultipleTakerBids batch-buys against signed LooksRare maker asks.',
    ]);
  } else {
    pushUnique(simulation.notes, [
      'executeTakerBid buys a signed LooksRare maker ask. The taker recipient receives the NFT.',
    ]);
  }
  const affiliate = labeledKind(decoded.affiliate, options);
  return {
    type: 'looksrare',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      fills,
      affiliate: decoded.affiliate,
      affiliateKind: affiliate.kind ?? 'unknown',
      affiliateLabel: affiliate.label,
      isAtomic: decoded.isAtomic,
    },
    ...metaFrom(risks, simulation),
  };
}


function blurInputReport(
  input: BlurDecoded['sell'],
  options: ReportOptions | undefined,
  depth: number,
  risks: string[],
  simulation: ReturnType<typeof emptySimulation>
): BlurInputReport {
  const paramsNested = nestedCalldataReport(input.order.extraParams, options, depth);
  const sigNested = nestedCalldataReport(input.extraSignature, options, depth);
  for (const nested of [paramsNested, sigNested]) {
    if (nested.report) {
      pushUnique(risks, nested.report.risks);
      if (grantsAccess(nested.report)) {
        pushUnique(risks, [BLUR_HIDDEN_GRANT_RISK]);
      }
      mergeSimulation(simulation, nested.report.simulation);
    }
  }
  const trader = labeledKind(input.order.trader, options);
  return {
    role: input.role,
    order: {
      trader: input.order.trader,
      traderKind: trader.kind ?? 'unknown',
      traderLabel: trader.label,
      side: input.order.side,
      sideKind: input.order.sideKind,
      matchingPolicy: input.order.matchingPolicy,
      matchingPolicyLabel: labelFor(input.order.matchingPolicy, options),
      collection: input.order.collection,
      collectionLabel: labelFor(input.order.collection, options),
      tokenId: input.order.tokenId.toString(),
      amount: input.order.amount.toString(),
      paymentToken: input.order.paymentToken,
      paymentTokenLabel: labelFor(input.order.paymentToken, options),
      price: input.order.price.toString(),
      listingTime: input.order.listingTime.toString(),
      expirationTime: input.order.expirationTime.toString(),
      fees: input.order.fees.map((fee) => {
        const recipient = labeledKind(fee.recipient, options);
        return {
          rate: fee.rate,
          recipient: fee.recipient,
          recipientKind: recipient.kind ?? 'unknown',
          recipientLabel: recipient.label,
        };
      }),
      salt: input.order.salt.toString(),
      extraParams: input.order.extraParams,
      extraParamsReport: paramsNested.report,
      extraParamsDepthLimited: paramsNested.depthLimited,
    },
    v: input.v,
    r: input.r,
    s: input.s,
    extraSignature: input.extraSignature,
    extraSignatureReport: sigNested.report,
    extraSignatureDepthLimited: sigNested.depthLimited,
    signatureVersion: input.signatureVersion,
    signatureVersionKind: input.signatureVersionKind,
    blockNumber: input.blockNumber.toString(),
  };
}

function blurReport(
  decoded: BlurDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  const sell = blurInputReport(decoded.sell, options, depth, risks, simulation);
  const buy = blurInputReport(decoded.buy, options, depth, risks, simulation);
  const addresses = [
    decoded.sell.order.trader,
    decoded.buy.order.trader,
    ...decoded.sell.order.fees.map((fee) => fee.recipient),
    ...decoded.buy.order.fees.map((fee) => fee.recipient),
  ];
  for (const address of addresses) {
    if (!isBlurNamedAddress(address)) continue;
    pushUnique(risks, [
      ...blocklistedSpenderRisks(address, options?.lists),
      ...phishingSpenderRisks(address, options?.phishingIndex),
    ]);
  }
  pushUnique(simulation.notes, [
    'execute matches a signed Blur sell order against a signed buy order on the Blur Exchange.',
  ]);
  return {
    type: 'blur',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      sell,
      buy,
    },
    ...metaFrom(risks, simulation),
  };
}

function sudoswapAddressReport(
  address: string | null,
  options: ReportOptions | undefined
): SudoswapAddressReport | null {
  if (!address) return null;
  const resolved = labeledKind(address, options);
  return {
    address,
    kind: resolved.kind ?? 'unknown',
    label: resolved.label,
  };
}

function sudoswapReport(
  decoded: SudoswapDecoded,
  options: ReportOptions | undefined
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  const swaps = decoded.swaps.map((swap): SudoswapSwapReport => {
    const pair = labeledKind(swap.pair, options);
    return {
      pair: swap.pair,
      pairKind: pair.kind ?? 'unknown',
      pairLabel: pair.label,
      nftIds: swap.nftIds.map((id) => id.toString()),
      numItems: swap.numItems?.toString() ?? null,
      maxCost: swap.maxCost?.toString() ?? null,
      minOutput: swap.minOutput?.toString() ?? null,
    };
  });
  const addresses = [
    ...decoded.swaps.map((swap) => swap.pair),
    decoded.ethRecipient,
    decoded.nftRecipient,
    decoded.tokenRecipient,
  ];
  for (const address of addresses) {
    if (!isSudoswapNamedAddress(address)) continue;
    pushUnique(risks, [
      ...blocklistedSpenderRisks(address, options?.lists),
      ...phishingSpenderRisks(address, options?.phishingIndex),
    ]);
  }
  if (sudoswapAcceptsZeroOutput(decoded)) {
    pushUnique(risks, [SUDOSWAP_ZERO_MIN_OUTPUT_RISK]);
  }
  pushUnique(simulation.notes, [
    decoded.direction === 'buy'
      ? `${decoded.variant} buys NFTs from Sudoswap pairs through the router.`
      : `${decoded.variant} sells the sender's NFTs into Sudoswap pairs through the router.`,
  ]);
  return {
    type: 'sudoswap',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      direction: decoded.direction,
      swaps,
      ethRecipient: sudoswapAddressReport(decoded.ethRecipient, options),
      nftRecipient: sudoswapAddressReport(decoded.nftRecipient, options),
      tokenRecipient: sudoswapAddressReport(decoded.tokenRecipient, options),
      inputAmount: decoded.inputAmount?.toString() ?? null,
      minOutput: decoded.minOutput?.toString() ?? null,
      deadline: decoded.deadline.toString(),
    },
    ...metaFrom(risks, simulation),
  };
}

function uniswapV2TokenReport(
  address: string,
  options: ReportOptions | undefined
): UniswapV2TokenReport {
  const resolved = labeledKind(address, options);
  return {
    address,
    kind: resolved.kind ?? 'unknown',
    label: resolved.label,
  };
}

function uniswapV2OptionalToken(
  address: string | null,
  options: ReportOptions | undefined
): UniswapV2TokenReport | null {
  if (!address) return null;
  return uniswapV2TokenReport(address, options);
}

function uniswapV2SimulationNote(decoded: UniswapV2Decoded): string {
  if (decoded.action === 'add_liquidity') {
    const pair = decoded.tokenB
      ? `${decoded.tokenA} / ${decoded.tokenB}`
      : `${decoded.tokenA} / native ETH`;
    return `${decoded.variant} deposits ${pair} into a Uniswap V2 pair through the router.`;
  }
  if (decoded.action === 'remove_liquidity') {
    const pair = decoded.tokenB
      ? `${decoded.tokenA} / ${decoded.tokenB}`
      : `${decoded.tokenA} / native ETH`;
    return `${decoded.variant} burns LP tokens and withdraws ${pair} through the Uniswap V2 router.`;
  }
  const hop =
    decoded.path.length > 0
      ? `${decoded.path[0]} -> ${decoded.path[decoded.path.length - 1]}`
      : 'empty path';
  const paid = decoded.tokenInIsEth
    ? 'native ETH'
    : decoded.amountIn != null
      ? `${decoded.amountIn} tokens`
      : 'tokens';
  return decoded.side === 'exact_in'
    ? `${decoded.variant} sells ${paid} through the Uniswap V2 router (${hop}).`
    : `${decoded.variant} buys a fixed output through the Uniswap V2 router (${hop}).`;
}

function uniswapV2Report(
  decoded: UniswapV2Decoded,
  options: ReportOptions | undefined
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  if (isUniswapV2NamedAddress(decoded.to)) {
    pushUnique(risks, [
      ...blocklistedSpenderRisks(decoded.to, options?.lists),
      ...phishingSpenderRisks(decoded.to, options?.phishingIndex),
    ]);
  }
  if (uniswapV2AcceptsZeroOutput(decoded)) {
    pushUnique(risks, [UNISWAP_V2_ZERO_MIN_OUTPUT_RISK]);
  }
  pushUnique(simulation.notes, [uniswapV2SimulationNote(decoded)]);
  const to = labeledKind(decoded.to, options);
  return {
    type: 'uniswap_v2',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      action: decoded.action,
      side: decoded.side,
      tokenInIsEth: decoded.tokenInIsEth,
      tokenOutIsEth: decoded.tokenOutIsEth,
      supportsFeeOnTransfer: decoded.supportsFeeOnTransfer,
      usesPermit: decoded.usesPermit,
      amountIn: decoded.amountIn?.toString() ?? null,
      amountOutMin: decoded.amountOutMin?.toString() ?? null,
      amountOut: decoded.amountOut?.toString() ?? null,
      amountInMax: decoded.amountInMax?.toString() ?? null,
      path: decoded.path.map((address) => uniswapV2TokenReport(address, options)),
      tokenA: uniswapV2OptionalToken(decoded.tokenA, options),
      tokenB: uniswapV2OptionalToken(decoded.tokenB, options),
      amountADesired: decoded.amountADesired?.toString() ?? null,
      amountBDesired: decoded.amountBDesired?.toString() ?? null,
      amountAMin: decoded.amountAMin?.toString() ?? null,
      amountBMin: decoded.amountBMin?.toString() ?? null,
      liquidity: decoded.liquidity?.toString() ?? null,
      approveMax: decoded.approveMax,
      to: decoded.to,
      toKind: to.kind ?? 'unknown',
      toLabel: to.label,
      deadline: decoded.deadline.toString(),
    },
    ...metaFrom(risks, simulation),
  };
}

function uniswapV3TokenReport(
  address: string,
  options: ReportOptions | undefined
): UniswapV3TokenReport {
  const resolved = labeledKind(address, options);
  return {
    address,
    kind: resolved.kind ?? 'unknown',
    label: resolved.label,
  };
}

function uniswapV3OptionalToken(
  address: string | null,
  options: ReportOptions | undefined
): UniswapV3TokenReport | null {
  return address ? uniswapV3TokenReport(address, options) : null;
}

function uniswapV3FamilyName(family: UniswapV3AbiFamily): string {
  return family === 'swap_router' ? 'SwapRouter' : 'SwapRouter02';
}

function uniswapV3SimulationNote(decoded: UniswapV3Decoded): string {
  const router = uniswapV3FamilyName(decoded.abiFamily);
  if (decoded.action === 'unwrap_weth') {
    return `${decoded.variant} unwraps WETH to native ETH through the Uniswap V3 ${router}.`;
  }
  if (decoded.action === 'sweep_token') {
    const token = decoded.token ?? 'tokens';
    return `${decoded.variant} sweeps leftover ${token} through the Uniswap V3 ${router}.`;
  }
  if (decoded.action === 'refund_eth') {
    return `${decoded.variant} refunds leftover native ETH to the caller through the Uniswap V3 ${router}.`;
  }
  const hop = `${decoded.tokenIn} -> ${decoded.tokenOut}`;
  const paid =
    decoded.amountIn != null ? `${decoded.amountIn} tokens` : 'tokens';
  return decoded.side === 'exact_in'
    ? `${decoded.variant} sells ${paid} through the Uniswap V3 ${router} (${hop}).`
    : `${decoded.variant} buys a fixed output through the Uniswap V3 ${router} (${hop}).`;
}

function uniswapV3ListedRisks(
  address: string | null | undefined,
  options: ReportOptions | undefined
): string[] {
  if (!isUniswapV3NamedAddress(address)) return [];
  return [
    ...blocklistedSpenderRisks(address, options?.lists),
    ...phishingSpenderRisks(address, options?.phishingIndex),
  ];
}

function uniswapV3Report(
  decoded: UniswapV3Decoded,
  options: ReportOptions | undefined
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  pushUnique(risks, uniswapV3ListedRisks(decoded.recipient, options));
  pushUnique(risks, uniswapV3ListedRisks(decoded.feeRecipient, options));
  if (uniswapV3AcceptsZeroOutput(decoded)) {
    pushUnique(risks, [UNISWAP_V3_ZERO_MIN_OUTPUT_RISK]);
  }
  pushUnique(simulation.notes, [uniswapV3SimulationNote(decoded)]);
  const recipient = labeledKind(decoded.recipient, options);
  const feeRecipient = labeledKind(decoded.feeRecipient, options);
  return {
    type: 'uniswap_v3',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      abiFamily: decoded.abiFamily,
      action: decoded.action,
      side: decoded.side,
      isSingle: decoded.isSingle,
      tokenIn: uniswapV3OptionalToken(decoded.tokenIn, options),
      tokenOut: uniswapV3OptionalToken(decoded.tokenOut, options),
      path: decoded.path.map((address) =>
        uniswapV3TokenReport(address, options)
      ),
      fees: decoded.fees.map((fee) => String(fee)),
      amountIn: decoded.amountIn?.toString() ?? null,
      amountOutMin: decoded.amountOutMin?.toString() ?? null,
      amountOut: decoded.amountOut?.toString() ?? null,
      amountInMax: decoded.amountInMax?.toString() ?? null,
      sqrtPriceLimitX96: decoded.sqrtPriceLimitX96?.toString() ?? null,
      recipient: decoded.recipient,
      recipientKind: recipient.kind ?? 'unknown',
      recipientLabel: recipient.label,
      deadline: decoded.deadline?.toString() ?? null,
      token: uniswapV3OptionalToken(decoded.token, options),
      feeBips: decoded.feeBips?.toString() ?? null,
      feeRecipient: decoded.feeRecipient,
      feeRecipientKind: decoded.feeRecipient
        ? (feeRecipient.kind ?? 'unknown')
        : null,
      feeRecipientLabel: decoded.feeRecipient ? feeRecipient.label : null,
    },
    ...metaFrom(risks, simulation),
  };
}

function nestedCalldataReport(
  data: string,
  options: ReportOptions | undefined,
  depth: number
): { report: JsonReport | null; depthLimited: boolean } {
  if (data === '0x') return { report: null, depthLimited: false };
  if (depth + 1 >= MAX_MULTICALL_DEPTH) {
    return { report: null, depthLimited: true };
  }
  try {
    return {
      report: generateJsonReportAt(data, options, depth + 1),
      depthLimited: false,
    };
  } catch {
    return { report: null, depthLimited: false };
  }
}

function labeledKind(
  address: string | null,
  options?: ReportOptions
): { kind: AddressKind | null; label: AddressLabel | null } {
  if (!address) return { kind: null, label: null };
  return {
    kind: spenderKindFor(address, options),
    label: labelFor(address, options),
  };
}

function oneInchReport(
  decoded: OneInchDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  const permitNested = nestedCalldataReport(decoded.permit, options, depth);
  const executorNested = nestedCalldataReport(
    decoded.executorData,
    options,
    depth
  );
  if (permitNested.report) {
    pushUnique(risks, permitNested.report.risks);
    if (grantsAccess(permitNested.report)) {
      pushUnique(risks, [ONEINCH_HIDDEN_GRANT_RISK]);
    }
    mergeSimulation(simulation, permitNested.report.simulation);
  }
  if (executorNested.report) {
    pushUnique(risks, executorNested.report.risks);
    if (grantsAccess(executorNested.report)) {
      pushUnique(risks, [ONEINCH_HIDDEN_GRANT_RISK]);
    }
    mergeSimulation(simulation, executorNested.report.simulation);
  }
  for (const address of [
    decoded.executor,
    decoded.srcReceiver,
    decoded.dstReceiver,
    decoded.recipient,
    decoded.clipperExchange,
  ]) {
    if (!address) continue;
    pushUnique(risks, [
      ...blocklistedSpenderRisks(address, options?.lists),
      ...phishingSpenderRisks(address, options?.phishingIndex),
    ]);
  }
  if (decoded.variant === 'swap') {
    pushUnique(simulation.notes, [
      'The Aggregation Router calls the named executor with the attached data. Tokens move through srcReceiver, then out to dstReceiver.',
    ]);
  } else if (
    decoded.variant === 'unoswap_to' ||
    decoded.variant === 'unoswap_to_with_permit'
  ) {
    pushUnique(simulation.notes, [
      'unoswapTo walks the packed pool list as the router contract and sends the output to the named recipient.',
    ]);
  } else {
    pushUnique(simulation.notes, [
      'clipperSwapTo fills against the named Clipper exchange and sends the output to the named recipient.',
    ]);
  }
  const executor = labeledKind(decoded.executor, options);
  const srcReceiver = labeledKind(decoded.srcReceiver, options);
  const dstReceiver = labeledKind(decoded.dstReceiver, options);
  const recipient = labeledKind(decoded.recipient, options);
  const clipper = labeledKind(decoded.clipperExchange, options);
  return {
    type: 'oneinch',
    payload: {
      variant: decoded.variant,
      signature: decoded.signature,
      executor: decoded.executor,
      srcToken: decoded.srcToken,
      dstToken: decoded.dstToken,
      srcReceiver: decoded.srcReceiver,
      dstReceiver: decoded.dstReceiver,
      recipient: decoded.recipient,
      clipperExchange: decoded.clipperExchange,
      amount: stringifyNullable(decoded.amount),
      minReturn: stringifyNullable(decoded.minReturn),
      flags: stringifyNullable(decoded.flags),
      partialFill: decoded.partialFill,
      requiresExtraEth: decoded.requiresExtraEth,
      shouldClaim: decoded.shouldClaim,
      srcIsEth: decoded.srcIsEth,
      dstIsEth: decoded.dstIsEth,
      pools: decoded.pools,
      poolAddresses: decoded.poolAddresses,
      goodUntil:
        decoded.goodUntil == null ? null : String(decoded.goodUntil),
      clipperR: decoded.clipperR,
      clipperVs: decoded.clipperVs,
      permit: decoded.permit,
      executorData: decoded.executorData,
      executorKind: executor.kind,
      executorLabel: executor.label,
      srcTokenLabel: labelFor(decoded.srcToken, options),
      dstTokenLabel: labelFor(decoded.dstToken, options),
      srcReceiverKind: srcReceiver.kind,
      srcReceiverLabel: srcReceiver.label,
      dstReceiverKind: dstReceiver.kind,
      dstReceiverLabel: dstReceiver.label,
      recipientKind: recipient.kind,
      recipientLabel: recipient.label,
      clipperExchangeKind: clipper.kind,
      clipperExchangeLabel: clipper.label,
      permitReport: permitNested.report,
      executorReport: executorNested.report,
      permitDepthLimited: permitNested.depthLimited,
      executorDepthLimited: executorNested.depthLimited,
    },
    ...metaFrom(risks, simulation),
  };
}

function userOpReport(
  decoded: HandleOpsDecoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const innerRisks: string[] = [];
  const simulation = emptySimulation();
  let calldataGrant = false;
  const paymasters: string[] = [];
  for (const op of decoded.ops) {
    if (op.paymaster) pushUnique(paymasters, [op.paymaster]);
  }
  if (paymasters.length > 0) pushUnique(risks, [ERC4337_PAYMASTER_RISK]);
  for (const paymaster of paymasters) {
    pushUnique(risks, [
      ...blocklistedSpenderRisks(paymaster, options?.lists),
      ...phishingSpenderRisks(paymaster, options?.phishingIndex),
    ]);
  }
  const ops: UserOpReport[] = decoded.ops.map((op) => {
    const innerOptions: ReportOptions = {
      ...options,
      from: op.sender,
      currentAllowance: undefined,
    };
    const calls: UserOpCallReport[] = op.innerCalls.map((call) => {
      let report: JsonReport | null = null;
      const tooDeep = call.data !== '0x' && depth + 1 >= MAX_MULTICALL_DEPTH;
      if (!tooDeep) {
        try {
          report = generateJsonReportAt(
            call.data,
            withCallTarget(innerOptions, call.target),
            depth + 1
          );
        } catch {
          report = null;
        }
      }
      if (report) {
        pushUnique(innerRisks, report.risks);
        if (grantsAccess(report)) calldataGrant = true;
        mergeSimulation(simulation, report.simulation);
      }
      return {
        target: call.target,
        value: call.value.toString(),
        data: call.data,
        report,
        depthLimited: tooDeep,
      };
    });
    return {
      sender: op.sender,
      nonce: op.nonce.toString(),
      initCode: op.initCode,
      callData: op.callData,
      callGasLimit: op.callGasLimit.toString(),
      verificationGasLimit: op.verificationGasLimit.toString(),
      preVerificationGas: op.preVerificationGas.toString(),
      maxFeePerGas: op.maxFeePerGas.toString(),
      maxPriorityFeePerGas: op.maxPriorityFeePerGas.toString(),
      paymasterAndData: op.paymasterAndData,
      paymaster: op.paymaster,
      signature: op.signature,
      calls,
    };
  });
  if (calldataGrant) pushUnique(risks, [ERC4337_CALLDATA_APPROVAL_RISK]);
  pushUnique(risks, innerRisks);
  pushUnique(simulation.notes, [
    'ERC-4337 handleOps runs each UserOperation from the account sender; a paymaster, if present, only sponsors gas.',
  ]);
  return {
    type: 'erc4337_userop',
    payload: {
      version: decoded.version,
      beneficiary: decoded.beneficiary,
      ops,
    },
    ...metaFrom(risks, simulation),
  };
}

function nativeValueNote(value: bigint, to: string | null): string {
  return to
    ? `Sends ${value} wei of native ETH to ${to}.`
    : `Sends ${value} wei of native ETH into the contract being created.`;
}

/**
 * Report for a raw tx with empty calldata: a plain native-value transfer
 * (or a zero-value self-cancel). The recipient gets the block-list and
 * phishing checks a spender would get.
 */
function nativeTransferReport(
  tx: ParsedRawTx,
  options?: ReportOptions
): JsonReport {
  const risks: string[] = [];
  const toZero = tx.to != null && isZeroAddress(tx.to);
  if (tx.value > 0n && toZero) risks.push(BURN_TO_ZERO_ADDRESS_RISK);
  if (tx.value > 0n && tx.to) {
    pushUnique(risks, [
      ...blocklistedSpenderRisks(tx.to, options?.lists),
      ...phishingSpenderRisks(tx.to, options?.phishingIndex),
    ]);
  }
  const simulation = emptySimulation();
  if (tx.value > 0n) simulation.notes.push(nativeValueNote(tx.value, tx.to));
  else simulation.notes.push('No value and no calldata: the transaction only consumes a nonce.');
  return {
    type: 'native_transfer',
    payload: {
      txType: tx.txType,
      chainId: tx.chainId != null ? tx.chainId.toString() : null,
      to: tx.to,
      value: tx.value.toString(),
      recipientKind: tx.to ? spenderKindFor(tx.to, options) : null,
      recipientLabel: labelFor(tx.to, options),
      isToZeroAddress: toZero,
    },
    ...metaFrom(risks, simulation),
  };
}

/**
 * Report for a raw tx whose calldata no decoder recognizes, or one that
 * creates a contract. The call itself stays unchecked, but the target, the
 * chain, and the value are known and still worth showing.
 */
function unknownCallReport(
  tx: ParsedRawTx,
  options?: ReportOptions
): JsonReport {
  const simulation = emptySimulation();
  if (tx.value > 0n) simulation.notes.push(nativeValueNote(tx.value, tx.to));
  return {
    type: 'unknown_call',
    payload: {
      txType: tx.txType,
      chainId: tx.chainId != null ? tx.chainId.toString() : null,
      to: tx.to,
      value: tx.value.toString(),
      selector: tx.to && tx.data.length >= 10 ? tx.data.slice(0, 10) : null,
      data: tx.data,
      targetKind: tx.to ? spenderKindFor(tx.to, options) : null,
      targetLabel: labelFor(tx.to, options),
    },
    ...metaFrom([], simulation),
  };
}

function typedDataOrderItem(
  item: SeaportOfferItem,
  options?: ReportOptions
): SeaportOfferReport {
  return {
    index: item.index,
    itemType: item.itemType,
    itemKind: item.itemKind,
    token: item.token,
    identifier: item.identifier.toString(),
    startAmount: item.startAmount.toString(),
    endAmount: item.endAmount.toString(),
    tokenLabel: labelFor(item.token, options),
  };
}

/**
 * Report for a message to sign. A grant in one is an approval the signer
 * never sends, so its spender gets the same checks as in an `approve`.
 */
function typedDataReport(
  decoded: TypedDataDecoded,
  options?: ReportOptions
): JsonReport {
  const risks: string[] = [];
  for (const grant of decoded.grants) {
    if (grant.isUnlimited) {
      pushUnique(risks, [
        grant.kind === 'nft_all' ? ERC721_APPROVE_ALL_RISK : UNLIMITED_PERMIT_RISK,
      ]);
    }
    if (decoded.kind.startsWith('permit2_') && grant.amount > 0n && grant.hasNoExpiry) {
      pushUnique(risks, [PERMIT2_NO_EXPIRY_RISK]);
    }
    pushUnique(risks, approvalGrantRisks(grant.spender, grant.amount > 0n, options));
  }
  const { payment } = decoded;
  if (payment && isZeroAddress(payment.to)) risks.push(BURN_TO_ZERO_ADDRESS_RISK);
  const simulation = emptySimulation();
  let safeTx: JsonReport | null = null;
  if (decoded.safeTx) {
    safeTx = withCoverage(
      safeExecReport(
        decoded.safeTx,
        { ...options, from: decoded.domain.verifyingContract ?? undefined },
        0
      )
    );
    pushUnique(risks, safeTx.risks);
    mergeSimulation(simulation, safeTx.simulation);
  }
  pushUnique(risks, typedDataRisks(decoded));
  simulation.notes.push(
    'Signing this sends no transaction. Whoever holds the signature decides when to use it.'
  );
  const { domain } = decoded;
  return {
    type: 'typed_data',
    payload: {
      kind: decoded.kind,
      primaryType: decoded.primaryType,
      typeString: decoded.typeString,
      domain: {
        ...domain,
        chainId: stringifyNullable(domain.chainId),
        contractLabel: labelFor(domain.verifyingContract, options),
      },
      digest: decoded.digest,
      owner: decoded.owner,
      grants: decoded.grants.map((grant) => ({
        kind: grant.kind,
        token: grant.token,
        tokenLabel: labelFor(grant.token, options),
        spender: grant.spender,
        spenderKind: spenderKindFor(grant.spender, options),
        spenderLabel: labelFor(grant.spender, options),
        amount: grant.amount.toString(),
        tokenId: stringifyNullable(grant.tokenId),
        expiration: stringifyNullable(grant.expiration),
        deadline: grant.deadline.toString(),
        isUnlimited: grant.isUnlimited,
        hasNoExpiry: grant.hasNoExpiry,
      })),
      orders: decoded.orders.map((order) => ({
        path: order.path,
        offerer: order.offerer,
        zone: order.zone,
        offer: order.offer.map((item) => typedDataOrderItem(item, options)),
        consideration: order.consideration.map((item) => ({
          ...typedDataOrderItem(item, options),
          recipient: item.recipient,
          recipientKind: spenderKindFor(item.recipient, options),
          recipientLabel: labelFor(item.recipient, options),
        })),
        startTime: order.startTime.toString(),
        endTime: order.endTime.toString(),
        paysOfferer: order.paysOfferer,
      })),
      payment: payment && {
        ...payment,
        tokenLabel: labelFor(payment.token, options),
        toKind: spenderKindFor(payment.to, options),
        toLabel: labelFor(payment.to, options),
        amount: payment.amount.toString(),
        validAfter: payment.validAfter.toString(),
        validBefore: payment.validBefore.toString(),
      },
      safeTx,
      witnessType: decoded.witnessType,
      unsignedFields: decoded.unsignedFields,
    },
    ...metaFrom(risks, simulation),
  };
}

/** Decode a raw tx and check the address it is sent to. */
function rawTxReport(tx: ParsedRawTx, options?: ReportOptions): JsonReport {
  const report = withCoverage(rawTxCallReport(tx, options));
  // These two already carry the target in their own payload.
  const inPayload =
    report.type === 'native_transfer' || report.type === 'unknown_call';
  return withListedAddresses(report, options, inPayload ? null : tx.to);
}

/**
 * Decode a raw tx's calldata and attach its native value: a note in the
 * simulation, plus a warning when the call is non-payable by standard.
 */
function rawTxCallReport(tx: ParsedRawTx, options?: ReportOptions): JsonReport {
  if (tx.data === '0x') return nativeTransferReport(tx, options);
  // Without a target the data is init code, not a call to a known function.
  if (tx.to == null) return unknownCallReport(tx, options);
  let report: JsonReport | null = null;
  try {
    report = generateJsonReport(tx.data, withCallTarget(options, tx.to));
  } catch {
    // A known selector with broken arguments is as unknown as a new one.
  }
  if (!report) return unknownCallReport(tx, options);
  if (tx.value === 0n) return report;
  const risks = [...report.risks];
  pushUnique(risks, nativeValueCallRisks(report.type, tx.value));
  const notes = [...report.simulation.notes];
  pushUnique(notes, [nativeValueNote(tx.value, tx.to)]);
  return {
    ...report,
    risks,
    riskDetails: describeRisks(risks),
    severity: highestSeverity(risks),
    simulation: { ...report.simulation, notes },
  } as JsonReport;
}

function eip7702Report(
  decoded: Eip7702Decoded,
  options: ReportOptions | undefined,
  depth: number
): JsonReport {
  const risks: string[] = [];
  const simulation = emptySimulation();
  if (hasEip7702Delegation(decoded)) {
    pushUnique(risks, [EIP7702_DELEGATION_RISK]);
  }
  if (hasEip7702BroadDelegate(decoded)) {
    pushUnique(risks, [EIP7702_BROAD_DELEGATE_RISK]);
  }
  for (const item of decoded.authorizations) {
    if (item.isRevocation) continue;
    pushUnique(
      risks,
      approvalGrantRisks(item.address, true, options)
    );
  }
  let innerReport: JsonReport | null = null;
  if (decoded.data !== '0x' && depth + 1 < MAX_MULTICALL_DEPTH) {
    try {
      innerReport = generateJsonReportAt(
        decoded.data,
        withCallTarget(options, decoded.to),
        depth + 1
      );
    } catch {
      innerReport = null;
    }
  }
  if (innerReport) {
    pushUnique(risks, innerReport.risks);
    pushUnique(risks, nativeValueCallRisks(innerReport.type, decoded.value));
    mergeSimulation(simulation, innerReport.simulation);
  }
  if (decoded.value > 0n) {
    pushUnique(simulation.notes, [nativeValueNote(decoded.value, decoded.to)]);
  }
  pushUnique(simulation.notes, [
    'EIP-7702 sets the sender EOA code to the designated contract until a later type-4 transaction clears it.',
  ]);
  return {
    type: 'eip7702',
    payload: {
      chainId: decoded.chainId.toString(),
      nonce: decoded.nonce.toString(),
      to: decoded.to,
      value: decoded.value.toString(),
      data: decoded.data,
      authorizations: decoded.authorizations.map((item) => ({
        chainId: item.chainId.toString(),
        address: item.address,
        nonce: item.nonce.toString(),
        yParity: item.yParity.toString(),
        r: item.r,
        s: item.s,
        isAnyChain: item.isAnyChain,
        isRevocation: item.isRevocation,
        delegateKind: spenderKindFor(item.address, options),
        delegateLabel: labelFor(item.address, options),
      })),
      innerReport,
    },
    ...metaFrom(risks, simulation),
  };
}

/**
 * Decode EVM calldata into a report. Batches (`multicall`, Multicall3
 * `aggregate*`, Safe `multiSend`), Safe `execTransaction`, Uniswap Universal Router
 * `execute`, CowSwap `settle`, 1inch Aggregation Router `swap`, and 0x
 * Exchange Proxy `transformERC20` / meta-transaction envelopes are split
 * and every inner call is analyzed with the same rules, up to
 * `MAX_MULTICALL_DEPTH` levels of nesting.
 */
export function generateJsonReport(
  data: string,
  options?: ReportOptions
): JsonReport | null {
  return generateJsonReportAt(data, options, 0);
}

function generateJsonReportAt(
  data: string,
  options: ReportOptions | undefined,
  depth: number
): JsonReport | null {
  const report = decodeCalldataAt(data, options, depth);
  return report && withListedAddresses(withCoverage(report), options);
}

function decodeCalldataAt(
  data: string,
  options: ReportOptions | undefined,
  depth: number
): JsonReport | null {
  const approve = decodeApprove(data, {
    to: options?.to,
    catalog: options?.catalog,
  });
  if (approve?.method === 'erc721_approve') {
    const collection = options?.to ? normalizeAddressKey(options.to) : null;
    return {
      type: 'erc721_approve',
      payload: {
        operator: approve.operator,
        tokenId: approve.tokenId.toString(),
        collection,
        classifiedBy: approve.classifiedBy,
        operatorKind: spenderKindFor(approve.operator, options),
        operatorLabel: labelFor(approve.operator, options),
        collectionKind: collection ? spenderKindFor(collection, options) : null,
        collectionLabel: labelFor(collection, options),
      },
      ...reportMeta(
        approvalGrantRisks(
          approve.operator,
          !isZeroAddress(approve.operator),
          options
        ),
        data,
        options
      ),
    };
  }
  if (approve?.method === 'erc20_approve') {
    const risks: string[] = [];
    if (approve.isUnlimitedApproval) risks.push(UNLIMITED_APPROVAL_RISK);
    risks.push(
      ...approvalGrantRisks(approve.spender, approve.amount > 0n, options)
    );
    return {
      type: 'erc20_approve',
      payload: {
        spender: approve.spender,
        amount: approve.amount.toString(),
        isUnlimitedApproval: approve.isUnlimitedApproval,
        spenderKind: spenderKindFor(approve.spender, options),
        spenderLabel: labelFor(approve.spender, options),
      },
      ...reportMeta(risks, data, options),
    };
  }

  // A permit is an approve signed off-chain, so it gets the same spender
  // checks. Anyone holding the signature can submit it, not just the owner.
  const permit = decodeErc20Permit(data);
  if (permit) {
    return {
      type: 'erc20_permit',
      payload: {
        variant: permit.variant,
        owner: permit.owner,
        spender: permit.spender,
        value: permit.value.toString(),
        deadline: permit.deadline.toString(),
        nonce: permit.nonce != null ? permit.nonce.toString() : null,
        allowed: permit.allowed,
        isUnlimitedPermit: permit.isUnlimitedPermit,
        hasNoExpiry: permit.hasNoExpiry,
        spenderKind: spenderKindFor(permit.spender, options),
        spenderLabel: labelFor(permit.spender, options),
      },
      ...reportMeta(
        [
          ...unlimitedPermitRisks(permit),
          ...approvalGrantRisks(permit.spender, permit.value > 0n, options),
        ],
        data,
        options
      ),
    };
  }

  const permit2 = decodePermit2(data);
  if (permit2) {
    return {
      type: 'permit2',
      payload: permit2Payload(permit2, options),
      ...reportMeta(permit2Risks(permit2, options), data, options),
    };
  }

  const batch = decodeMulticall(data);
  if (batch) {
    return multicallReport(batch, options, depth);
  }

  const transfer = decodeErc20Transfer(data);
  if (transfer) {
    const risks: string[] = [];
    if (transfer.isToZeroAddress) risks.push(BURN_TO_ZERO_ADDRESS_RISK);
    return {
      type: 'erc20_transfer',
      payload: {
        to: transfer.to,
        amount: transfer.amount.toString(),
        isToZeroAddress: transfer.isToZeroAddress,
        toLabel: labelFor(transfer.to, options),
      },
      ...reportMeta(risks, data, options),
    };
  }

  const inc = decodeErc20IncreaseAllowance(data);
  if (inc) {
    // Same reach as approve(max), and drainers use it because wallets that
    // warn about approve() often skip this one.
    const risks: string[] = [];
    if (inc.isUnlimitedIncrease) risks.push(UNLIMITED_APPROVAL_RISK);
    risks.push(
      ...approvalGrantRisks(inc.spender, inc.amountDelta > 0n, options)
    );
    return {
      type: 'erc20_increaseAllowance',
      payload: {
        spender: inc.spender,
        amountDelta: inc.amountDelta.toString(),
        spenderKind: spenderKindFor(inc.spender, options),
        spenderLabel: labelFor(inc.spender, options),
      },
      ...reportMeta(risks, data, options),
    };
  }

  const dec = decodeErc20DecreaseAllowance(data);
  if (dec) {
    return {
      type: 'erc20_decreaseAllowance',
      payload: {
        spender: dec.spender,
        amountDelta: dec.amountDelta.toString(),
        spenderKind: spenderKindFor(dec.spender, options),
        spenderLabel: labelFor(dec.spender, options),
      },
      ...reportMeta([], data, options),
    };
  }

  const nft = decodeErc721SetApprovalForAll(data);
  if (nft) {
    // Same ABI selector as ERC-1155; report both possible standards.
    return {
      type: 'nft_setApprovalForAll',
      payload: {
        operator: nft.operator,
        approved: nft.approved,
        isApproveAll: nft.isApproveAll,
        standards: ['erc721', 'erc1155'],
        operatorKind: spenderKindFor(nft.operator, options),
        operatorLabel: labelFor(nft.operator, options),
      },
      ...reportMeta(
        [
          ...erc721ApproveAllRisks(data),
          ...erc1155ApproveAllRisks(data),
          ...approvalGrantRisks(nft.operator, nft.approved, options),
        ],
        data,
        options
      ),
    };
  }

  const handleOps = decodeHandleOps(data);
  if (handleOps) {
    return userOpReport(handleOps, options, depth);
  }

  const safe = decodeSafeExec(data);
  if (safe) {
    return safeExecReport(safe, options, depth);
  }

  const safeChange = decodeSafeChange(data);
  if (safeChange) {
    return safeChangeReport(safeChange, options);
  }

  const router = decodeUniversalRouter(data);
  if (router) {
    return universalRouterReport(router, options, depth);
  }

  const cowswap = decodeCowswap(data);
  if (cowswap) {
    return cowswapReport(cowswap, options, depth);
  }

  const oneInch = decodeOneInch(data);
  if (oneInch) {
    return oneInchReport(oneInch, options, depth);
  }

  const zeroEx = decodeZeroEx(data);
  if (zeroEx) {
    return zeroExReport(zeroEx, options, depth);
  }

  const seaport = decodeSeaport(data);
  if (seaport) {
    return seaportReport(seaport, options, depth);
  }

  const looksrare = decodeLooksRare(data);
  if (looksrare) {
    return looksrareReport(looksrare, options, depth);
  }

  const blur = decodeBlur(data);
  if (blur) {
    return blurReport(blur, options, depth);
  }

  const sudoswap = decodeSudoswap(data);
  if (sudoswap) {
    return sudoswapReport(sudoswap, options);
  }

  const uniswapV2 = decodeUniswapV2(data);
  if (uniswapV2) {
    return uniswapV2Report(uniswapV2, options);
  }

  const uniswapV3 = decodeUniswapV3(data);
  if (uniswapV3) {
    return uniswapV3Report(uniswapV3, options);
  }

  // Calls without a dedicated risk rule (transferFrom, safeTransferFrom,
  // batch transfers, ...) still get decoded through the generic ABI path.
  const generic = decodeCommonAbi(data);
  if (generic) {
    return {
      type: 'abi_call',
      payload: {
        functionName: generic.functionName,
        signature: generic.signature,
        selector: generic.selector,
        standards: generic.standards,
        args: generic.args,
      },
      ...reportMeta([], data, options),
    };
  }

  return null;
}

function solanaReport(
  skeleton: SolanaTxSkeleton,
  options?: ReportOptions
): JsonReport {
  const associatedTokenAccounts = detectAssociatedTokenAccounts(skeleton);
  const splTokenInstructions = detectSplTokenInstructions(skeleton);
  const systemInstructions = detectSystemInstructions(skeleton);
  const suspiciousCpi = detectSuspiciousCpi(
    skeleton,
    options?.suspiciousPrograms
  );
  const risks = [
    ...associatedTokenAccountRisks(associatedTokenAccounts),
    ...(splTokenInstructions.some(isUnlimitedSplApproval)
      ? [UNLIMITED_APPROVAL_RISK]
      : []),
    ...splTokenRisks(splTokenInstructions),
    ...systemRisks(systemInstructions),
    ...suspiciousCpiRisks(suspiciousCpi),
  ];
  const simulation = emptySimulation();
  for (const ix of splTokenInstructions) {
    // A token account has one delegate, so an approve replaces the last one.
    if (ix.delegate === null) continue;
    simulation.allowances.push({
      owner: ix.owner ?? 'unknown',
      spender: ix.delegate,
      mode: 'set',
      delta: null,
      newValue: ix.amount,
      wouldRevert: false,
    });
  }
  return {
    type: 'solana_tx',
    payload: {
      ...skeleton,
      associatedTokenAccounts,
      splTokenInstructions,
      systemInstructions,
      suspiciousCpi,
    },
    ...metaFrom(risks, simulation),
  };
}

function formatSignedDelta(delta: string): string {
  if (delta === '0' || delta.startsWith('-')) return delta;
  return `+${delta}`;
}

function formatAllowanceFooter(change: AllowanceDelta): string {
  const who = change.spender;
  if (change.wouldRevert) {
    return `Allowance (${who}): ${change.mode} would revert`;
  }
  if (change.mode === 'set') {
    return `Allowance (${who}): set to ${change.newValue}`;
  }
  if (change.mode === 'increase') {
    return `Allowance (${who}): +${change.delta}`;
  }
  return `Allowance (${who}): ${change.delta}`;
}

/** One plain-text line describing an associated token account instruction. */
export function formatAtaLine(ata: SolanaAtaInstruction): string {
  const check =
    ata.matchesDerivation === null
      ? 'unchecked'
      : ata.matchesDerivation
        ? 'derivation ok'
        : `MISMATCH expected ${ata.expectedAddress}`;
  return `ATA [${ata.instructionIndex}] ${ata.kind}: account=${ata.associatedAccount ?? 'unknown'} wallet=${ata.wallet ?? 'unknown'} mint=${ata.mint ?? 'unknown'} (${check})`;
}

/** One plain-text line describing a decoded SPL Token instruction. */
export function formatSplTokenLine(ix: SolanaSplInstruction): string {
  const program = ix.isToken2022 ? 'token-2022' : 'token';
  const prefix = `SPL [${ix.instructionIndex}] ${ix.kind} (${program})`;
  const source = ix.source ?? 'unknown';
  const by = `owner=${ix.owner ?? 'unknown'}`;
  const mint = ix.mint ? ` mint=${ix.mint}` : '';
  const amount =
    ix.decimals == null
      ? (ix.amount ?? '?')
      : `${ix.amount ?? '?'} (${ix.decimals} decimals)`;
  switch (ix.kind) {
    case 'transfer':
    case 'transfer_checked':
      return `${prefix}: ${amount} from ${source} to ${ix.destination ?? 'unknown'} ${by}${mint}`;
    case 'approve':
    case 'approve_checked': {
      const limit = isUnlimitedSplApproval(ix) ? 'unlimited' : amount;
      return `${prefix}: ${ix.delegate ?? 'unknown'} may move ${limit} from ${source} ${by}${mint}`;
    }
    case 'revoke':
      return `${prefix}: no delegate for ${source} ${by}`;
    case 'burn':
    case 'burn_checked':
      return `${prefix}: ${amount} from ${source} ${by}${mint}`;
    case 'mint_to':
    case 'mint_to_checked':
      return `${prefix}: ${amount} to ${ix.destination ?? 'unknown'} authority=${ix.currentAuthority ?? 'unknown'}${mint}`;
    case 'freeze_account':
    case 'thaw_account':
      return `${prefix}: ${ix.account ?? 'unknown'} authority=${ix.currentAuthority ?? 'unknown'}${mint}`;
    case 'close_account':
      return `${prefix}: ${ix.account ?? 'unknown'} pays out to ${ix.destination ?? 'unknown'} ${by}`;
    case 'set_authority': {
      const next = ix.isAuthorityRevoked
        ? 'revoked'
        : `new=${ix.newAuthority ?? 'unknown'}`;
      return `${prefix} ${ix.authorityType ?? 'other'}: account=${ix.account ?? 'unknown'} current=${ix.currentAuthority ?? 'unknown'} ${next}`;
    }
  }
}

/** One plain-text line describing a suspicious Solana CPI hit. */
export function formatCpiLine(hit: SolanaCpiHit): string {
  const role = hit.role === 'invoked' ? 'invoked' : 'cpi-target';
  return `CPI [${hit.instructionIndex}] ${role} ${hit.label} (${hit.category}): ${hit.programId}`;
}

function describeInnerReport(report: JsonReport | null): string {
  if (!report) return 'unrecognized';
  const what =
    report.type === 'safe_change'
      ? `${report.type} (${describeSafeChange(report.payload)})`
      : report.type;
  return report.risks.length > 0
    ? `${what} [${report.severity}: ${report.risks.join(', ')}]`
    : what;
}

/** One line per inner call, indented for nested batches. */
export function formatMulticallCallLines(
  calls: readonly MulticallCallReport[],
  indent: string
): string[] {
  const lines: string[] = [];
  for (const call of calls) {
    const parts = [`Call [${call.index}]`];
    if (call.target) parts.push(`target=${call.target}`);
    if (call.value != null && call.value !== '0') parts.push(`value=${call.value}`);
    if (call.allowFailure) parts.push('allowFailure');
    if (call.operation === 'delegatecall') parts.push('delegatecall');
    const what = call.depthLimited
      ? 'nested batch not analyzed (depth limit)'
      : describeInnerReport(call.report);
    lines.push(`${indent}${parts.join(' ')}: ${what}`);
    if (call.report?.type === 'multicall') {
      lines.push(...formatMulticallCallLines(call.report.payload.calls, `${indent}  `));
    }
  }
  return lines;
}

/** One line per CowSwap trade and interaction, with nested inner reports. */
export function formatCowswapLines(
  report: Extract<JsonReport, { type: 'cowswap' }>,
  indent: string
): string[] {
  const lines: string[] = [];
  for (const trade of report.payload.trades) {
    const receiver = trade.receiverIsOwner ? 'owner' : trade.receiver;
    lines.push(
      `${indent}Trade [${trade.index}] ${trade.kind} sell=${trade.sellAmount} buy=${trade.buyAmount} receiver=${receiver} scheme=${trade.signingScheme}`
    );
  }
  for (const item of report.payload.interactions) {
    const named = formatAddressLabel(item.targetLabel);
    const target = named ? `${item.target} (${named})` : item.target;
    const what = item.depthLimited
      ? 'nested call not analyzed (depth limit)'
      : describeInnerReport(item.innerReport);
    lines.push(
      item.innerReport || item.depthLimited
        ? `${indent}Interaction [${item.index}] ${item.stage} target=${target} value=${item.value}: ${what}`
        : `${indent}Interaction [${item.index}] ${item.stage} target=${target} value=${item.value}`
    );
    if (item.innerReport?.type === 'multicall') {
      lines.push(
        ...formatMulticallCallLines(item.innerReport.payload.calls, `${indent}  `)
      );
    }
    if (item.innerReport?.type === 'cowswap') {
      lines.push(...formatCowswapLines(item.innerReport, `${indent}  `));
    }
    if (item.innerReport?.type === 'oneinch') {
      lines.push(...formatOneInchLines(item.innerReport, `${indent}  `));
    }
    if (item.innerReport?.type === 'zeroex') {
      lines.push(...formatZeroExLines(item.innerReport, `${indent}  `));
    }
    if (item.innerReport?.type === 'seaport') {
      lines.push(...formatSeaportLines(item.innerReport, `${indent}  `));
    }
  }
  return lines;
}

/** One line per nested 1inch permit and executor call. */
export function formatOneInchLines(
  report: Extract<JsonReport, { type: 'oneinch' }>,
  indent: string
): string[] {
  const lines: string[] = [];
  const dest = report.payload.dstReceiver ?? report.payload.recipient;
  if (dest) {
    const named = formatAddressLabel(
      report.payload.dstReceiverLabel ?? report.payload.recipientLabel
    );
    lines.push(`${indent}Recipient: ${named ? `${dest} (${named})` : dest}`);
  }
  if (report.payload.permitReport || report.payload.permitDepthLimited) {
    const what = report.payload.permitDepthLimited
      ? 'nested call not analyzed (depth limit)'
      : describeInnerReport(report.payload.permitReport);
    lines.push(`${indent}Permit: ${what}`);
    if (report.payload.permitReport?.type === 'oneinch') {
      lines.push(
        ...formatOneInchLines(report.payload.permitReport, `${indent}  `)
      );
    }
  }
  if (report.payload.executorReport || report.payload.executorDepthLimited) {
    const named = formatAddressLabel(report.payload.executorLabel);
    const target = report.payload.executor
      ? named
        ? `${report.payload.executor} (${named})`
        : report.payload.executor
      : 'executor';
    const what = report.payload.executorDepthLimited
      ? 'nested call not analyzed (depth limit)'
      : describeInnerReport(report.payload.executorReport);
    lines.push(`${indent}Executor ${target}: ${what}`);
    if (report.payload.executorReport?.type === 'multicall') {
      lines.push(
        ...formatMulticallCallLines(
          report.payload.executorReport.payload.calls,
          `${indent}  `
        )
      );
    }
    if (report.payload.executorReport?.type === 'oneinch') {
      lines.push(
        ...formatOneInchLines(report.payload.executorReport, `${indent}  `)
      );
    }
    if (report.payload.executorReport?.type === 'zeroex') {
      lines.push(
        ...formatZeroExLines(report.payload.executorReport, `${indent}  `)
      );
    }
    if (report.payload.executorReport?.type === 'seaport') {
      lines.push(
        ...formatSeaportLines(report.payload.executorReport, `${indent}  `)
      );
    }
  }
  return lines;
}

/** One line per nested 0x transformer step and meta-tx calldata. */
export function formatZeroExLines(
  report: Extract<JsonReport, { type: 'zeroex' }>,
  indent: string
): string[] {
  const lines: string[] = [];
  if (report.payload.feeRecipient) {
    const named = formatAddressLabel(report.payload.feeRecipientLabel);
    lines.push(
      `${indent}Fee recipient: ${named ? `${report.payload.feeRecipient} (${named})` : report.payload.feeRecipient}`
    );
  }
  if (report.payload.taker) {
    const named = formatAddressLabel(report.payload.takerLabel);
    lines.push(
      `${indent}Taker: ${named ? `${report.payload.taker} (${named})` : report.payload.taker}`
    );
  }
  for (const item of report.payload.transformations) {
    const what = item.depthLimited
      ? 'nested call not analyzed (depth limit)'
      : describeInnerReport(item.innerReport);
    lines.push(
      item.innerReport || item.depthLimited
        ? `${indent}Transform [${item.index}] nonce=${item.deploymentNonce}: ${what}`
        : `${indent}Transform [${item.index}] nonce=${item.deploymentNonce}`
    );
    if (item.innerReport?.type === 'multicall') {
      lines.push(
        ...formatMulticallCallLines(item.innerReport.payload.calls, `${indent}  `)
      );
    }
    if (item.innerReport?.type === 'oneinch') {
      lines.push(...formatOneInchLines(item.innerReport, `${indent}  `));
    }
    if (item.innerReport?.type === 'zeroex') {
      lines.push(...formatZeroExLines(item.innerReport, `${indent}  `));
    }
    if (item.innerReport?.type === 'seaport') {
      lines.push(...formatSeaportLines(item.innerReport, `${indent}  `));
    }
  }
  if (report.payload.callReport || report.payload.callDepthLimited) {
    const what = report.payload.callDepthLimited
      ? 'nested call not analyzed (depth limit)'
      : describeInnerReport(report.payload.callReport);
    lines.push(`${indent}Call data: ${what}`);
    if (report.payload.callReport?.type === 'multicall') {
      lines.push(
        ...formatMulticallCallLines(
          report.payload.callReport.payload.calls,
          `${indent}  `
        )
      );
    }
    if (report.payload.callReport?.type === 'oneinch') {
      lines.push(
        ...formatOneInchLines(report.payload.callReport, `${indent}  `)
      );
    }
    if (report.payload.callReport?.type === 'zeroex') {
      lines.push(...formatZeroExLines(report.payload.callReport, `${indent}  `));
    }
    if (report.payload.callReport?.type === 'seaport') {
      lines.push(...formatSeaportLines(report.payload.callReport, `${indent}  `));
    }
  }
  return lines;
}

/** One line per nested Seaport extraData call and consideration recipient. */
export function formatSeaportLines(
  report: Extract<JsonReport, { type: 'seaport' }>,
  indent: string
): string[] {
  const lines: string[] = [];
  if (report.payload.recipient) {
    const named = formatAddressLabel(report.payload.recipientLabel);
    lines.push(
      `${indent}Recipient: ${named ? `${report.payload.recipient} (${named})` : report.payload.recipient}`
    );
  }
  for (const item of report.payload.consideration) {
    const named = formatAddressLabel(item.recipientLabel);
    const dest = named
      ? `${item.recipient} (${named})`
      : item.recipient;
    lines.push(
      `${indent}Consideration [${item.index}] ${item.itemKind} ${item.startAmount} -> ${dest}`
    );
  }
  if (report.payload.extraReport || report.payload.extraDepthLimited) {
    const what = report.payload.extraDepthLimited
      ? 'nested call not analyzed (depth limit)'
      : describeInnerReport(report.payload.extraReport);
    lines.push(`${indent}Extra data: ${what}`);
    if (report.payload.extraReport?.type === 'multicall') {
      lines.push(
        ...formatMulticallCallLines(
          report.payload.extraReport.payload.calls,
          `${indent}  `
        )
      );
    }
    if (report.payload.extraReport?.type === 'seaport') {
      lines.push(
        ...formatSeaportLines(report.payload.extraReport, `${indent}  `)
      );
    }
  }
  return lines;
}

/** One line per LooksRare fill, affiliate, and nested additionalParameters. */
export function formatLooksRareLines(
  report: Extract<JsonReport, { type: 'looksrare' }>,
  indent: string
): string[] {
  const lines: string[] = [];
  if (isLooksRareNamedAddress(report.payload.affiliate)) {
    const named = formatAddressLabel(report.payload.affiliateLabel);
    lines.push(
      `${indent}Affiliate: ${named ? `${report.payload.affiliate} (${named})` : report.payload.affiliate}`
    );
  }
  for (const fill of report.payload.fills) {
    const named = formatAddressLabel(fill.taker.recipientLabel);
    const dest = named
      ? `${fill.taker.recipient} (${named})`
      : fill.taker.recipient;
    const item = fill.taker.itemId != null ? ` item=${fill.taker.itemId}` : '';
    lines.push(
      `${indent}Fill [${fill.index}] ${fill.maker.quoteKind} ${fill.maker.strategyKind} price=${fill.maker.price}${item} -> ${dest}`
    );
    for (const [label, nested, limited] of [
      ['Taker parameters', fill.taker.additionalReport, fill.taker.additionalDepthLimited],
      ['Maker parameters', fill.maker.additionalReport, fill.maker.additionalDepthLimited],
    ] as const) {
      if (!nested && !limited) continue;
      const what = limited
        ? 'nested call not analyzed (depth limit)'
        : describeInnerReport(nested);
      lines.push(`${indent}  ${label}: ${what}`);
      if (nested?.type === 'multicall') {
        lines.push(
          ...formatMulticallCallLines(nested.payload.calls, `${indent}    `)
        );
      }
      if (nested?.type === 'looksrare') {
        lines.push(...formatLooksRareLines(nested, `${indent}    `));
      }
      if (nested?.type === 'blur') {
        lines.push(...formatBlurLines(nested, `${indent}    `));
      }
      if (nested?.type === 'seaport') {
        lines.push(...formatSeaportLines(nested, `${indent}    `));
      }
    }
  }
  return lines;
}


/** One line per Sudoswap pair swap, then the recipients and limits. */
export function formatSudoswapLines(
  report: Extract<JsonReport, { type: 'sudoswap' }>,
  indent: string
): string[] {
  const p = report.payload;
  const lines: string[] = [];
  const named = (item: SudoswapAddressReport | null): string | null => {
    if (!item) return null;
    const label = formatAddressLabel(item.label);
    return label ? `${item.address} (${label})` : item.address;
  };
  p.swaps.forEach((swap, index) => {
    const parts = [`Pair [${index}] ${swap.pair}`];
    const label = formatAddressLabel(swap.pairLabel);
    if (label) parts.push(`(${label})`);
    if (swap.nftIds.length > 0) parts.push(`ids=${swap.nftIds.join(',')}`);
    if (swap.numItems != null) parts.push(`items=${swap.numItems}`);
    if (swap.maxCost != null) parts.push(`maxCost=${swap.maxCost}`);
    if (swap.minOutput != null) parts.push(`minOutput=${swap.minOutput}`);
    lines.push(`${indent}${parts.join(' ')}`);
  });
  const recipients: Array<[string, SudoswapAddressReport | null]> = [
    ['NFT recipient', p.nftRecipient],
    ['ETH refund to', p.ethRecipient],
    ['Payment to', p.tokenRecipient],
  ];
  for (const [label, item] of recipients) {
    const text = named(item);
    if (text) lines.push(`${indent}${label}: ${text}`);
  }
  if (p.inputAmount != null) lines.push(`${indent}Input amount: ${p.inputAmount}`);
  if (p.minOutput != null) lines.push(`${indent}Minimum output: ${p.minOutput}`);
  lines.push(`${indent}Deadline: ${p.deadline}`);
  return lines;
}

function formatUniswapV2TokenLine(
  indent: string,
  label: string,
  token: UniswapV2TokenReport
): string {
  const named = formatAddressLabel(token.label);
  return named
    ? `${indent}${label} ${token.address} (${named})`
    : `${indent}${label} ${token.address}`;
}

/** Path hops, pair tokens, recipient, and limits for a Uniswap V2 Router call. */
export function formatUniswapV2Lines(
  report: Extract<JsonReport, { type: 'uniswap_v2' }>,
  indent: string
): string[] {
  const p = report.payload;
  const lines: string[] = [];
  p.path.forEach((token, index) => {
    lines.push(formatUniswapV2TokenLine(indent, `Path [${index}]`, token));
  });
  if (p.tokenA) {
    lines.push(formatUniswapV2TokenLine(indent, 'Token A:', p.tokenA));
  }
  if (p.tokenB) {
    lines.push(formatUniswapV2TokenLine(indent, 'Token B:', p.tokenB));
  }
  const named = formatAddressLabel(p.toLabel);
  lines.push(
    named ? `${indent}Recipient: ${p.to} (${named})` : `${indent}Recipient: ${p.to}`
  );
  if (p.amountIn != null) lines.push(`${indent}Amount in: ${p.amountIn}`);
  if (p.amountOutMin != null) {
    lines.push(`${indent}Minimum output: ${p.amountOutMin}`);
  }
  if (p.amountOut != null) lines.push(`${indent}Amount out: ${p.amountOut}`);
  if (p.amountInMax != null) lines.push(`${indent}Maximum input: ${p.amountInMax}`);
  if (p.amountADesired != null) {
    lines.push(`${indent}Amount A desired: ${p.amountADesired}`);
  }
  if (p.amountBDesired != null) {
    lines.push(`${indent}Amount B desired: ${p.amountBDesired}`);
  }
  if (p.amountAMin != null) lines.push(`${indent}Amount A min: ${p.amountAMin}`);
  if (p.amountBMin != null) lines.push(`${indent}Amount B min: ${p.amountBMin}`);
  if (p.liquidity != null) lines.push(`${indent}Liquidity: ${p.liquidity}`);
  if (p.approveMax != null) {
    lines.push(`${indent}Approve max: ${p.approveMax ? 'yes' : 'no'}`);
  }
  lines.push(`${indent}Deadline: ${p.deadline}`);
  return lines;
}

function formatUniswapV3TokenLine(
  indent: string,
  label: string,
  token: UniswapV3TokenReport
): string {
  const named = formatAddressLabel(token.label);
  return named
    ? `${indent}${label} ${token.address} (${named})`
    : `${indent}${label} ${token.address}`;
}

/** Path hops, recipient, and limits for a Uniswap V3 SwapRouter call. */
export function formatUniswapV3Lines(
  report: Extract<JsonReport, { type: 'uniswap_v3' }>,
  indent: string
): string[] {
  const p = report.payload;
  const lines: string[] = [];
  if (p.tokenIn) {
    lines.push(formatUniswapV3TokenLine(indent, 'Token in:', p.tokenIn));
  }
  if (p.tokenOut) {
    lines.push(formatUniswapV3TokenLine(indent, 'Token out:', p.tokenOut));
  }
  if (p.token) {
    lines.push(formatUniswapV3TokenLine(indent, 'Token:', p.token));
  }
  p.path.forEach((token, index) => {
    const fee = p.fees[index];
    const hop =
      fee != null ? `Path [${index}] fee=${fee}` : `Path [${index}]`;
    lines.push(formatUniswapV3TokenLine(indent, hop, token));
  });
  if (p.action !== 'refund_eth') {
    const named = formatAddressLabel(p.recipientLabel);
    lines.push(
      named
        ? `${indent}Recipient: ${p.recipient} (${named})`
        : `${indent}Recipient: ${p.recipient}`
    );
  }
  if (p.amountIn != null) lines.push(`${indent}Amount in: ${p.amountIn}`);
  if (p.amountOutMin != null) {
    lines.push(`${indent}Minimum output: ${p.amountOutMin}`);
  }
  if (p.amountOut != null) lines.push(`${indent}Amount out: ${p.amountOut}`);
  if (p.amountInMax != null) {
    lines.push(`${indent}Maximum input: ${p.amountInMax}`);
  }
  if (p.sqrtPriceLimitX96 != null) {
    lines.push(`${indent}Sqrt price limit: ${p.sqrtPriceLimitX96}`);
  }
  if (p.feeBips != null) lines.push(`${indent}Fee bips: ${p.feeBips}`);
  if (p.feeRecipient) {
    const feeName = formatAddressLabel(p.feeRecipientLabel);
    lines.push(
      feeName
        ? `${indent}Fee recipient: ${p.feeRecipient} (${feeName})`
        : `${indent}Fee recipient: ${p.feeRecipient}`
    );
  }
  if (p.deadline != null) lines.push(`${indent}Deadline: ${p.deadline}`);
  return lines;
}

/** One line per Blur sell/buy input, fees, and nested extra bytes. */
export function formatBlurLines(
  report: Extract<JsonReport, { type: 'blur' }>,
  indent: string
): string[] {
  const lines: string[] = [];
  for (const side of [report.payload.sell, report.payload.buy]) {
    const named = formatAddressLabel(side.order.traderLabel);
    const trader = named
      ? `${side.order.trader} (${named})`
      : side.order.trader;
    lines.push(
      `${indent}${side.role} ${side.order.sideKind} price=${side.order.price} token=${side.order.tokenId} trader=${trader}`
    );
    for (const fee of side.order.fees) {
      const feeName = formatAddressLabel(fee.recipientLabel);
      const dest = feeName
        ? `${fee.recipient} (${feeName})`
        : fee.recipient;
      lines.push(`${indent}  fee rate=${fee.rate} -> ${dest}`);
    }
    const nestedParts: Array<[string, JsonReport | null, boolean]> = [
      ['Extra params', side.order.extraParamsReport, side.order.extraParamsDepthLimited],
      ['Extra signature', side.extraSignatureReport, side.extraSignatureDepthLimited],
    ];
    for (const [label, nested, limited] of nestedParts) {
      if (!nested && !limited) continue;
      const what = limited
        ? 'nested call not analyzed (depth limit)'
        : describeInnerReport(nested);
      lines.push(`${indent}  ${label}: ${what}`);
      if (nested?.type === 'multicall') {
        lines.push(
          ...formatMulticallCallLines(nested.payload.calls, `${indent}    `)
        );
      }
      if (nested?.type === 'blur') {
        lines.push(...formatBlurLines(nested, `${indent}    `));
      }
      if (nested?.type === 'looksrare') {
        lines.push(...formatLooksRareLines(nested, `${indent}    `));
      }
      if (nested?.type === 'seaport') {
        lines.push(...formatSeaportLines(nested, `${indent}    `));
      }
    }
  }
  return lines;
}

/** One line per Universal Router command, indented for nested sub-plans. */
export function formatUniversalRouterCommandLines(
  commands: readonly UniversalRouterCommandReport[],
  indent: string
): string[] {
  const lines: string[] = [];
  for (const command of commands) {
    const parts = [`Command [${command.index}] ${command.kind}`];
    if (command.allowRevert) parts.push('allowRevert');
    if (command.spender) parts.push(`spender=${command.spender}`);
    if (command.recipient) parts.push(`recipient=${command.recipient}`);
    if (command.amount != null) parts.push(`amount=${command.amount}`);
    const what = command.depthLimited
      ? 'nested plan not analyzed (depth limit)'
      : describeInnerReport(command.innerReport);
    lines.push(
      command.innerReport || command.depthLimited
        ? `${indent}${parts.join(' ')}: ${what}`
        : `${indent}${parts.join(' ')}`
    );
    if (command.innerReport?.type === 'universal_router') {
      lines.push(
        ...formatUniversalRouterCommandLines(
          command.innerReport.payload.commands,
          `${indent}  `
        )
      );
    }
  }
  return lines;
}

function formatSafeLines(report: JsonReport): string[] {
  if (report.type !== 'safe_exec') return [];
  const { payload } = report;
  const lines = [`Target kind: ${payload.targetKind}`];
  const named = formatAddressLabel(payload.targetLabel);
  if (named) lines.push(`Target label: ${named}`);
  if (payload.signatureCount != null) {
    lines.push(`Signatures: ${payload.signatureCount}`);
  }
  if (payload.innerReport) {
    lines.push(`Inner: ${describeInnerReport(payload.innerReport)}`);
    if (payload.innerReport.type === 'multicall') {
      lines.push(...formatMulticallCallLines(payload.innerReport.payload.calls, '  '));
    }
  }
  return lines;
}

/**
 * Extra plain-text lines for CLI output: spender/operator kind, collected
 * risk ids with reasons, and stub balance/allowance deltas. Empty when
 * there is nothing extra to print.
 */
export function formatReportFooter(report: JsonReport): string[] {
  const lines: string[] = [];
  switch (report.type) {
    case 'erc20_approve':
    case 'erc20_permit':
    case 'erc20_increaseAllowance':
    case 'erc20_decreaseAllowance': {
      lines.push(`Spender kind: ${report.payload.spenderKind}`);
      const spender = formatAddressLabel(report.payload.spenderLabel);
      if (spender) lines.push(`Spender label: ${spender}`);
      break;
    }
    case 'erc721_approve': {
      lines.push(`Operator kind: ${report.payload.operatorKind}`);
      const operator = formatAddressLabel(report.payload.operatorLabel);
      if (operator) lines.push(`Operator label: ${operator}`);
      const collection = formatAddressLabel(report.payload.collectionLabel);
      if (collection) lines.push(`Collection label: ${collection}`);
      break;
    }
    case 'permit2': {
      if (report.payload.spenderKind) {
        lines.push(`Spender kind: ${report.payload.spenderKind}`);
      }
      const spender = formatAddressLabel(report.payload.spenderLabel);
      if (spender) lines.push(`Spender label: ${spender}`);
      const to = formatAddressLabel(report.payload.toLabel);
      if (to) lines.push(`Recipient label: ${to}`);
      break;
    }
    case 'nft_setApprovalForAll': {
      lines.push(`Operator kind: ${report.payload.operatorKind}`);
      const operator = formatAddressLabel(report.payload.operatorLabel);
      if (operator) lines.push(`Operator label: ${operator}`);
      break;
    }
    case 'erc20_transfer': {
      const to = formatAddressLabel(report.payload.toLabel);
      if (to) lines.push(`Recipient label: ${to}`);
      break;
    }
    case 'native_transfer': {
      const named = formatAddressLabel(report.payload.recipientLabel);
      if (named) lines.push(`Recipient label: ${named}`);
      break;
    }
    case 'unknown_call': {
      const target = formatAddressLabel(report.payload.targetLabel);
      if (target) lines.push(`Target label: ${target}`);
      break;
    }
    case 'multicall':
      lines.push(...formatMulticallCallLines(report.payload.calls, ''));
      break;
    case 'universal_router':
      lines.push(...formatUniversalRouterCommandLines(report.payload.commands, ''));
      break;
    case 'cowswap':
      lines.push(...formatCowswapLines(report, ''));
      break;
    case 'oneinch':
      lines.push(...formatOneInchLines(report, ''));
      break;
    case 'zeroex':
      lines.push(...formatZeroExLines(report, ''));
      break;
    case 'seaport':
      lines.push(...formatSeaportLines(report, ''));
      break;
    case 'looksrare':
      lines.push(...formatLooksRareLines(report, ''));
      break;
    case 'blur':
      lines.push(...formatBlurLines(report, ''));
      break;
    case 'sudoswap':
      lines.push(...formatSudoswapLines(report, ''));
      break;
    case 'uniswap_v2':
      lines.push(...formatUniswapV2Lines(report, ''));
      break;
    case 'uniswap_v3':
      lines.push(...formatUniswapV3Lines(report, ''));
      break;
    case 'typed_data':
      if (report.payload.safeTx) {
        lines.push(...formatSafeLines(report.payload.safeTx));
      }
      break;
    case 'safe_exec':
      lines.push(...formatSafeLines(report));
      break;
    case 'safe_change': {
      if (report.payload.addedKind) {
        lines.push(`New address kind: ${report.payload.addedKind}`);
      }
      const added = formatAddressLabel(report.payload.addedLabel);
      if (added) lines.push(`New address label: ${added}`);
      break;
    }
    case 'eip7702':
      lines.push(`Authorizations: ${report.payload.authorizations.length}`);
      for (const [index, item] of report.payload.authorizations.entries()) {
        const kind = item.isRevocation
          ? 'revoke'
          : item.isAnyChain
            ? 'any-chain'
            : `chain ${item.chainId}`;
        const named = formatAddressLabel(item.delegateLabel);
        lines.push(
          `Delegate [${index}] ${item.address} (${kind}, ${item.delegateKind}${named ? `, ${named}` : ''})`
        );
      }
      break;
    case 'erc4337_userop':
      lines.push(`EntryPoint: ${report.payload.version}`);
      lines.push(`User operations: ${report.payload.ops.length}`);
      for (const [opIndex, op] of report.payload.ops.entries()) {
        lines.push(
          `Op [${opIndex}] sender=${op.sender} paymaster=${op.paymaster ?? 'none'}`
        );
        for (const [callIndex, call] of op.calls.entries()) {
          const target = call.target ?? 'callData';
          lines.push(
            `  Call [${callIndex}] target=${target} value=${call.value}: ${describeInnerReport(call.report)}`
          );
        }
      }
      break;
    case 'abi_call':
      lines.push(`Standards: ${report.payload.standards.join(', ')}`);
      break;
    case 'solana_tx':
      lines.push(`Version: ${report.payload.version}`);
      lines.push(`Fee payer: ${report.payload.feePayer ?? 'unknown'}`);
      lines.push(`Instructions: ${report.payload.instructions.length}`);
      for (const ata of report.payload.associatedTokenAccounts) {
        lines.push(formatAtaLine(ata));
      }
      for (const spl of report.payload.splTokenInstructions) {
        lines.push(formatSplTokenLine(spl));
      }
      for (const ix of report.payload.systemInstructions) {
        lines.push(formatSystemLine(ix));
      }
      for (const hit of report.payload.suspiciousCpi) {
        lines.push(formatCpiLine(hit));
      }
      break;
    case 'plugin_decode':
      lines.push(`Plugin: ${report.payload.pluginId}`);
      lines.push(`Chain: ${report.payload.chain}`);
      lines.push(`Summary: ${report.payload.summary}`);
      for (const [key, value] of Object.entries(report.payload.fields)) {
        lines.push(`${key}: ${value}`);
      }
      break;
    default:
      break;
  }
  if (report.risks.length > 0) {
    lines.push(`Severity: ${report.severity}`);
    lines.push(`Risks: ${report.risks.join(', ')}`);
    for (const detail of report.riskDetails) {
      lines.push(
        `Reason: ${detail.id} [${detail.severity}]: ${detail.reason}`
      );
    }
  }
  for (const item of report.listedAddresses) {
    lines.push(`Listed address: ${formatListedAddressLine(item)}`);
  }
  for (const item of report.unchecked) {
    lines.push(`Not checked: ${formatUncheckedLine(item)}`);
  }
  for (const balance of report.simulation.balances) {
    lines.push(
      `Balance delta (${balance.account}): ${formatSignedDelta(balance.delta)}`
    );
  }
  for (const allowance of report.simulation.allowances) {
    lines.push(formatAllowanceFooter(allowance));
  }
  for (const operator of report.simulation.operators) {
    lines.push(
      `Operator (${operator.operator}): ${operator.approved ? 'granted' : 'revoked'}`
    );
  }
  for (const note of report.simulation.notes) {
    lines.push(`Sim note: ${note}`);
  }
  if (report.liveCall) {
    lines.push(formatLiveCallLine(report.liveCall));
  }
  return lines;
}

/**
 * Build a `plugin_decode` report for a third-party chain decoder. Built-in
 * EVM and Solana plugins use their dedicated report types instead.
 */
export function pluginDecodeReport(
  plugin: Pick<ChainDecoderPlugin<JsonReport>, 'id' | 'name'>,
  spec: {
    summary: string;
    fields?: Record<string, string | number | boolean | null>;
    risks?: string[];
  }
): JsonReport {
  const risks = spec.risks ?? [];
  return {
    type: 'plugin_decode',
    payload: {
      pluginId: plugin.id,
      chain: plugin.name,
      summary: spec.summary,
      fields: spec.fields ?? {},
    },
    ...metaFrom(risks, emptySimulation()),
  };
}

/**
 * Built-in Ethereum decoder: reads EIP-712 typed data, unwraps a raw tx when
 * present, then runs the ERC calldata decoders. Returns null for other input.
 */
export const EVM_DECODER: ChainDecoderPlugin<JsonReport> = defineChainDecoder({
  id: 'evm',
  name: 'Ethereum',
  tryDecode(input, options) {
    const reportOptions = options as ReportOptions | undefined;
    if (isTypedDataInput(input)) {
      // Broken typed data throws. No other decoder reads JSON, and a message
      // that cannot be read must not look like one that was checked.
      const decoded = decodeTypedData(input);
      return (
        decoded &&
        withListedAddresses(
          withCoverage(typedDataReport(decoded, reportOptions)),
          reportOptions
        )
      );
    }
    try {
      const type4 = parseEip7702(input);
      if (type4) {
        return withListedAddresses(
          withCoverage(eip7702Report(type4, reportOptions, 0)),
          reportOptions
        );
      }
    } catch {
      // Malformed type-4 bytes fall through like other typed prefixes.
    }
    try {
      const unwrapped = extractDataAndChainIdFromRawTx(input);
      if (unwrapped) {
        return rawTxReport(unwrapped, reportOptions);
      }
    } catch {
      // Typed-prefix bytes that are not a well-formed EVM tx fall through.
    }
    try {
      return generateJsonReport(input, reportOptions);
    } catch {
      return null;
    }
  },
});

/**
 * Built-in Solana decoder: parses a legacy/v0 skeleton and attaches ATA
 * plus suspicious-CPI findings.
 */
export const SOLANA_DECODER: ChainDecoderPlugin<JsonReport> = defineChainDecoder({
  id: 'solana',
  name: 'Solana',
  tryDecode(input, options) {
    const skeleton = parseSolanaTxSkeleton(input);
    if (!skeleton) return null;
    return withCoverage(solanaReport(skeleton, options as ReportOptions | undefined));
  },
});

/** Default host registry: EVM first, then Solana. */
export const DEFAULT_DECODER_REGISTRY: DecoderRegistry<JsonReport> =
  createDecoderRegistry([EVM_DECODER, SOLANA_DECODER]);

/**
 * Accepts ERC-20 calldata, a full EVM raw transaction (legacy or typed-2),
 * EIP-712 typed data as JSON,
 * a serialized Solana transaction (hex or base64), or input claimed by a
 * custom decoder in `options.decoders`. Plugins run in registry order.
 */
export function generateJsonReportFromAny(
  input: string,
  options?: ReportOptions
): JsonReport | null {
  const registry = options?.decoders ?? DEFAULT_DECODER_REGISTRY;
  return registry.decode(input, options);
}

