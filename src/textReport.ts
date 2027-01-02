import type { AbiArgValue } from './evm/abi';
import { parseEip1559Fees } from './evm/eip1559';
import { extractDataAndChainIdFromRawTx } from './evm/rawtx';
import { decodeTypedData } from './evm/typedData';
import { highestSeverity, type RiskDetail } from './risks';
import {
  formatReportFooter,
  generateJsonReportFromAny,
  type JsonReport,
  type ReportOptions,
  type SeaportOfferReport,
  type TypedDataGrantReport,
} from './report';
import { formatAddressLabel } from './evm/catalog';
import { describeSafeChange } from './evm/safeChange';

function formatAbiValue(value: AbiArgValue): string {
  return Array.isArray(value)
    ? `[${value.map(formatAbiValue).join(', ')}]`
    : String(value);
}

function formatGrantAmount(grant: TypedDataGrantReport): string {
  if (grant.kind === 'nft') return `#${grant.tokenId}`;
  if (grant.kind === 'nft_all') return grant.isUnlimited ? 'every token' : 'nothing';
  return grant.isUnlimited ? 'unlimited' : grant.amount;
}

/** `erc721 0xabc… #12 x1`, with both amounts when they differ. */
function formatOrderItem(item: SeaportOfferReport): string {
  const amount =
    item.startAmount === item.endAmount
      ? item.startAmount
      : `${item.startAmount} to ${item.endAmount}`;
  const label = formatAddressLabel(item.tokenLabel);
  if (item.itemKind === 'native') return `${amount} wei`;
  const token = `${item.token}${label ? ` (${label})` : ''}`;
  if (item.itemKind === 'erc20') return `${amount} of ${token}`;
  const id = item.itemKind.endsWith('_with_criteria')
    ? 'any id that fits the criteria'
    : `#${item.identifier}`;
  return `${item.itemKind} ${token} ${id} x${amount}`;
}

/**
 * "Detected:" header lines for a decoded report. These match the CLI
 * text output so screenshots, unit tests, and `tx-sim-risk` stay in sync.
 */
export function formatDetectedHeader(report: JsonReport): string[] {
  switch (report.type) {
    case 'erc20_approve':
      return [
        'Detected: ERC-20 approve(address,uint256)',
        `Spender: ${report.payload.spender}`,
        `Amount: ${report.payload.amount}`,
        `Unlimited approval: ${report.payload.isUnlimitedApproval ? 'yes' : 'no'}`,
      ];
    case 'erc721_approve': {
      const lines = [
        'Detected: ERC-721 approve(address,uint256)',
        `Operator: ${report.payload.operator}`,
        `Token id: ${report.payload.tokenId}`,
      ];
      if (report.payload.collection) {
        lines.push(`Collection: ${report.payload.collection}`);
      }
      return lines;
    }
    case 'erc20_permit': {
      const p = report.payload;
      const lines = [
        `Detected: ERC-20 ${p.variant === 'dai' ? 'DAI-style ' : 'EIP-2612 '}permit`,
        `Owner: ${p.owner}`,
        `Spender: ${p.spender}`,
        `Value: ${p.value}`,
        `${p.variant === 'dai' ? 'Expiry' : 'Deadline'}: ${p.deadline}${p.hasNoExpiry ? ' (never expires)' : ''}`,
      ];
      if (p.nonce != null) lines.push(`Nonce: ${p.nonce}`);
      if (p.allowed != null) lines.push(`Allowed: ${p.allowed ? 'yes' : 'no'}`);
      lines.push(`Unlimited permit: ${p.isUnlimitedPermit ? 'yes' : 'no'}`);
      return lines;
    }
    case 'permit2': {
      const p = report.payload;
      const labels: Record<typeof p.variant, string> = {
        approve: 'Permit2 approve',
        permit: 'Permit2 permit',
        permit_batch: 'Permit2 permit (batch)',
        permit_transfer_from: 'Permit2 permitTransferFrom',
      };
      const lines = [`Detected: ${labels[p.variant]}`, `Token: ${p.token}`];
      if (p.owner) lines.push(`Owner: ${p.owner}`);
      if (p.spender) lines.push(`Spender: ${p.spender}`);
      if (p.to) lines.push(`To: ${p.to}`);
      lines.push(`Amount: ${p.amount}`);
      if (p.requestedAmount != null) {
        lines.push(`Requested amount: ${p.requestedAmount}`);
      }
      if (p.expiration != null) lines.push(`Expiration: ${p.expiration}`);
      if (p.deadline != null) lines.push(`Deadline: ${p.deadline}`);
      if (p.nonce != null) lines.push(`Nonce: ${p.nonce}`);
      if (p.variant === 'permit_batch') {
        lines.push(`Entries: ${p.allowances.length}`);
      }
      lines.push(`Never expires: ${p.hasNoExpiry ? 'yes' : 'no'}`);
      lines.push(`Unlimited: ${p.isUnlimited ? 'yes' : 'no'}`);
      return lines;
    }
    case 'typed_data': {
      const p = report.payload;
      const contract = p.domain.verifyingContract;
      const label = formatAddressLabel(p.domain.contractLabel);
      const lines = [
        `Detected: EIP-712 message to sign, ${p.primaryType}${p.kind === 'unknown' ? ' (unknown type)' : ''}`,
        `Domain: ${p.domain.name ?? 'unnamed'}`,
        `Contract: ${contract ?? 'not named'}${label ? ` (${label})` : ''}`,
        `Chain ID: ${p.domain.chainId ?? 'not named'}`,
        `Digest: ${p.digest}`,
      ];
      if (p.owner) lines.push(`${p.safeTx ? 'Safe' : 'Owner'}: ${p.owner}`);
      if (p.safeTx) lines.push(...formatDetectedHeader(p.safeTx).slice(1));
      if (p.kind === 'erc3009_cancel') {
        lines.push('Cancels a signed transfer that nobody has used yet');
      }
      if (p.payment) {
        const token = formatAddressLabel(p.payment.tokenLabel);
        const to = formatAddressLabel(p.payment.toLabel);
        lines.push(
          `Pays: ${p.payment.amount} of ${p.payment.token ?? 'an unnamed token'}${token ? ` (${token})` : ''}`,
          `  to: ${p.payment.to} (${p.payment.toKind}${to ? `, ${to}` : ''})`,
          `  until: ${p.payment.validBefore}, submitted by ${p.payment.submitter}`
        );
      }
      for (const grant of p.grants) {
        const token = formatAddressLabel(grant.tokenLabel);
        const spender = formatAddressLabel(grant.spenderLabel);
        lines.push(
          `Spender: ${grant.spender} (${grant.spenderKind}${spender ? `, ${spender}` : ''})`,
          `  can take: ${formatGrantAmount(grant)} of ${grant.token ?? 'an unnamed token'}${token ? ` (${token})` : ''}${grant.kind === 'transfer' ? ', once' : ''}`,
          `  until: ${grant.hasNoExpiry ? 'never expires' : (grant.expiration ?? grant.deadline)}`
        );
      }
      for (const order of p.orders) {
        lines.push(`Order${order.path ? ` ${order.path}` : ''} by ${order.offerer}`);
        for (const item of order.offer) {
          lines.push(`  gives: ${formatOrderItem(item)}`);
        }
        for (const item of order.consideration) {
          const to = item.recipient === order.offerer ? 'the offerer' : item.recipient;
          lines.push(`  pays: ${formatOrderItem(item)} to ${to}`);
        }
        if (order.consideration.length === 0) lines.push('  pays: nothing');
      }
      for (const path of p.unsignedFields) {
        lines.push(`Not part of the signature: ${path}`);
      }
      return lines;
    }
    case 'eip7702': {
      const p = report.payload;
      const lines = [
        'Detected: EIP-7702 type-4 transaction',
        `Chain ID: ${p.chainId}`,
        `Authorizations: ${p.authorizations.length}`,
      ];
      if (p.to) lines.push(`To: ${p.to}`);
      if (p.value !== '0') lines.push(`Value: ${p.value}`);
      p.authorizations.forEach((item, index) => {
        const scope = item.isRevocation
          ? 'revoke'
          : item.isAnyChain
            ? 'any-chain'
            : `chain ${item.chainId}`;
        lines.push(
          `  [${index}] delegate=${item.address} ${scope}`
        );
      });
      return lines;
    }
    case 'safe_exec': {
      const p = report.payload;
      const lines = [
        `Detected: Safe ${p.signature}`,
        `To: ${p.to}`,
        `Operation: ${p.operation}`,
        `Value: ${p.value}`,
      ];
      if (p.innerReport) {
        lines.push(`Inner: ${p.innerReport.type}`);
      } else if (p.data === '0x') {
        lines.push('Inner: native transfer');
      } else if (p.depthLimited) {
        lines.push('Inner: not analyzed (depth limit)');
      }
      return lines;
    }
    case 'safe_change': {
      const p = report.payload;
      const lines = [
        `Detected: Safe ${p.signature}`,
        `Change: ${describeSafeChange(p)}`,
      ];
      if (p.safe) lines.push(`Safe: ${p.safe}`);
      return lines;
    }
    case 'universal_router': {
      const p = report.payload;
      const lines = [
        `Detected: Uniswap Universal Router ${p.signature}`,
        `Commands: ${p.commands.length}`,
      ];
      if (p.deadline != null) lines.push(`Deadline: ${p.deadline}`);
      p.commands.forEach((command) => {
        const extra = command.allowRevert ? ' (allowRevert)' : '';
        lines.push(`  [${command.index}] ${command.kind}${extra}`);
      });
      return lines;
    }
    case 'cowswap': {
      const p = report.payload;
      if (p.variant === 'settle') {
        const lines = [
          `Detected: CowSwap ${p.signature}`,
          `Tokens: ${p.tokens.length}`,
          `Trades: ${p.trades.length}`,
        ];
        p.trades.forEach((item) => {
          const receiver = item.receiverIsOwner ? 'owner' : item.receiver;
          lines.push(
            `  trade [${item.index}] ${item.kind} ${item.signingScheme} receiver=${receiver}`
          );
        });
        lines.push(`Interactions: ${p.interactions.length}`);
        p.interactions.forEach((item) => {
          lines.push(
            `  interaction [${item.index}] ${item.stage} target=${item.target}`
          );
        });
        return lines;
      }
      const lines = [`Detected: CowSwap ${p.signature}`];
      if (p.orderUid) lines.push(`Order UID: ${p.orderUid}`);
      if (p.signed != null) lines.push(`Signed: ${p.signed ? 'yes' : 'no'}`);
      return lines;
    }
    case 'oneinch': {
      const p = report.payload;
      const lines = [`Detected: 1inch Aggregation Router ${p.signature}`];
      if (p.executor) lines.push(`Executor: ${p.executor}`);
      if (p.srcToken) {
        lines.push(
          `Src token: ${p.srcToken}${p.srcIsEth ? ' (native ETH)' : ''}`
        );
      }
      if (p.dstToken) {
        lines.push(
          `Dst token: ${p.dstToken}${p.dstIsEth ? ' (native ETH)' : ''}`
        );
      }
      if (p.amount != null) lines.push(`Amount: ${p.amount}`);
      if (p.minReturn != null) lines.push(`Min return: ${p.minReturn}`);
      if (p.dstReceiver) lines.push(`Dst receiver: ${p.dstReceiver}`);
      if (p.recipient) lines.push(`Recipient: ${p.recipient}`);
      if (p.clipperExchange) {
        lines.push(`Clipper exchange: ${p.clipperExchange}`);
      }
      if (p.pools.length > 0) lines.push(`Pools: ${p.pools.length}`);
      lines.push(`Permit: ${p.permit === '0x' ? 'none' : 'nested'}`);
      if (p.variant === 'swap') {
        lines.push(
          `Executor data: ${p.executorData === '0x' ? 'none' : 'nested'}`
        );
      }
      return lines;
    }
    case 'seaport': {
      const p = report.payload;
      const lines = [`Detected: Seaport ${p.signature}`];
      lines.push(`Offerer: ${p.offerer}`);
      if (p.basicRoute) lines.push(`Route: ${p.basicRoute}`);
      lines.push(`Offer items: ${p.offer.length}`);
      lines.push(`Consideration items: ${p.consideration.length}`);
      if (p.recipient) lines.push(`Recipient: ${p.recipient}`);
      if (p.extraData !== '0x') lines.push('Extra data: nested');
      return lines;
    }
    case 'looksrare': {
      const p = report.payload;
      const lines = [`Detected: LooksRare V2 ${p.signature}`];
      lines.push(`Fills: ${p.fills.length}`);
      const first = p.fills[0];
      if (first) {
        lines.push(`Collection: ${first.maker.collection}`);
        lines.push(`Price: ${first.maker.price}`);
        lines.push(`Recipient: ${first.taker.recipient}`);
        if (
          first.taker.additionalParameters !== '0x' ||
          first.maker.additionalParameters !== '0x'
        ) {
          lines.push('Additional parameters: nested');
        }
      }
      if (p.isAtomic != null) {
        lines.push(`Atomic: ${p.isAtomic ? 'yes' : 'no'}`);
      }
      return lines;
    }
    case 'blur': {
      const p = report.payload;
      const lines = [`Detected: Blur Exchange ${p.signature}`];
      lines.push(`Collection: ${p.sell.order.collection}`);
      lines.push(`Price: ${p.sell.order.price}`);
      lines.push(`Sell trader: ${p.sell.order.trader}`);
      lines.push(`Buy trader: ${p.buy.order.trader}`);
      if (
        p.sell.order.extraParams !== '0x' ||
        p.buy.order.extraParams !== '0x' ||
        p.sell.extraSignature !== '0x' ||
        p.buy.extraSignature !== '0x'
      ) {
        lines.push('Extra data: nested');
      }
      return lines;
    }
    case 'sudoswap': {
      const p = report.payload;
      const lines = [`Detected: Sudoswap router ${p.signature}`];
      lines.push(`Direction: ${p.direction === 'buy' ? 'buy NFTs' : 'sell NFTs'}`);
      lines.push(`Pairs: ${p.swaps.length}`);
      return lines;
    }
    case 'uniswap_v2': {
      const p = report.payload;
      const lines = [`Detected: Uniswap V2 router ${p.signature}`];
      if (p.action === 'swap') {
        lines.push(`Side: ${p.side === 'exact_in' ? 'exact in' : 'exact out'}`);
        if (p.tokenInIsEth) lines.push('Pays: native ETH');
        if (p.tokenOutIsEth) lines.push('Receives: native ETH');
        if (p.supportsFeeOnTransfer) lines.push('Fee-on-transfer: yes');
        lines.push(`Path: ${p.path.length} tokens`);
      } else {
        lines.push(
          `Action: ${p.action === 'add_liquidity' ? 'add liquidity' : 'remove liquidity'}`
        );
        if (p.tokenInIsEth) lines.push('Pays: native ETH');
        if (p.tokenOutIsEth) lines.push('Receives: native ETH');
        if (p.supportsFeeOnTransfer) lines.push('Fee-on-transfer: yes');
        if (p.usesPermit) lines.push('Permit: yes');
      }
      lines.push(`Recipient: ${p.to}`);
      return lines;
    }
    case 'uniswap_v3': {
      const p = report.payload;
      const router =
        p.abiFamily === 'swap_router' ? 'SwapRouter' : 'SwapRouter02';
      const lines = [`Detected: Uniswap V3 ${router} ${p.signature}`];
      if (p.action === 'swap') {
        lines.push(`Side: ${p.side === 'exact_in' ? 'exact in' : 'exact out'}`);
        lines.push(`Pool: ${p.isSingle ? 'single' : `${p.path.length} tokens`}`);
      } else if (p.action === 'unwrap_weth') {
        lines.push('Action: unwrap WETH');
      } else if (p.action === 'sweep_token') {
        lines.push('Action: sweep token');
      } else {
        lines.push('Action: refund ETH');
      }
      if (p.action !== 'refund_eth') {
        lines.push(`Recipient: ${p.recipient}`);
      }
      return lines;
    }
    case 'zeroex': {
      const p = report.payload;
      const lines = [`Detected: 0x Exchange Proxy ${p.signature}`];
      if (p.inputToken) {
        lines.push(
          `Input token: ${p.inputToken}${p.inputIsEth ? ' (native ETH)' : ''}`
        );
      }
      if (p.outputToken) {
        lines.push(
          `Output token: ${p.outputToken}${p.outputIsEth ? ' (native ETH)' : ''}`
        );
      }
      if (p.inputTokenAmount != null) {
        lines.push(`Amount: ${p.inputTokenAmount}`);
      }
      if (p.minOutputTokenAmount != null) {
        lines.push(`Min return: ${p.minOutputTokenAmount}`);
      }
      if (p.transformations.length > 0) {
        lines.push(`Transformations: ${p.transformations.length}`);
      }
      if (p.signer) lines.push(`Signer: ${p.signer}`);
      if (p.maker) lines.push(`Maker: ${p.maker}`);
      if (p.taker) lines.push(`Taker: ${p.taker}`);
      if (p.feeRecipient) lines.push(`Fee recipient: ${p.feeRecipient}`);
      if (p.takerTokenFillAmount != null) {
        lines.push(`Fill amount: ${p.takerTokenFillAmount}`);
      }
      if (
        p.variant === 'execute_meta_transaction' ||
        p.variant === 'execute_meta_transaction_v2'
      ) {
        lines.push(
          `Call data: ${p.callData === '0x' ? 'none' : 'nested'}`
        );
      }
      return lines;
    }
    case 'erc4337_userop': {
      const lines = [
        `Detected: ERC-4337 handleOps (${report.payload.version})`,
        `Ops: ${report.payload.ops.length}`,
        `Beneficiary: ${report.payload.beneficiary}`,
      ];
      report.payload.ops.forEach((op, opIndex) => {
        lines.push(
          `  [${opIndex}] sender=${op.sender} paymaster=${op.paymaster ?? 'none'}`
        );
        op.calls.forEach((call, callIndex) => {
          const target = call.target ?? 'callData';
          const inner = call.report?.type ?? 'unknown';
          const risks =
            call.report && call.report.risks.length > 0
              ? ` risks=${call.report.risks.join(',')}`
              : '';
          lines.push(
            `    call ${callIndex} target=${target} value=${call.value} type=${inner}${risks}`
          );
        });
      });
      return lines;
    }
    case 'multicall': {
      const p = report.payload;
      const lines = [`Detected: ${p.signature} batch`, `Calls: ${p.calls.length}`];
      if (p.deadline != null) lines.push(`Deadline: ${p.deadline}`);
      if (p.previousBlockhash != null) {
        lines.push(`Previous block hash: ${p.previousBlockhash}`);
      }
      if (p.totalValue !== '0') lines.push(`Total value: ${p.totalValue}`);
      lines.push(
        `Inner calls run as: ${p.variant === 'multi_send' ? 'the Safe' : p.forwardsAsContract ? 'Multicall3 contract' : 'original sender'}`
      );
      return lines;
    }
    case 'native_transfer': {
      const p = report.payload;
      return [
        `Detected: native ETH transfer (${p.txType} tx, no calldata)`,
        `Chain ID: ${p.chainId ?? 'unknown'}`,
        `To: ${p.to ?? 'contract creation'}`,
        `Value (wei): ${p.value}`,
        `Recipient kind: ${p.recipientKind ?? 'n/a'}`,
      ];
    }
    case 'unknown_call': {
      const p = report.payload;
      return [
        p.to
          ? `Detected: contract call with unknown calldata (${p.txType} tx)`
          : `Detected: contract creation (${p.txType} tx)`,
        `Chain ID: ${p.chainId ?? 'unknown'}`,
        `To: ${p.to ?? 'contract creation'}`,
        `Selector: ${p.selector ?? 'none'}`,
        `Value (wei): ${p.value}`,
        `Target kind: ${p.targetKind ?? 'n/a'}`,
      ];
    }
    case 'erc20_transfer':
      return [
        'Detected: ERC-20 transfer(address,uint256)',
        `To: ${report.payload.to}`,
        `Amount: ${report.payload.amount}`,
        `Burn address: ${report.payload.isToZeroAddress ? 'yes' : 'no'}`,
      ];
    case 'erc20_increaseAllowance':
      return [
        'Detected: ERC-20 increaseAllowance(address,uint256)',
        `Spender: ${report.payload.spender}`,
        `Delta: +${report.payload.amountDelta}`,
      ];
    case 'erc20_decreaseAllowance':
      return [
        'Detected: ERC-20 decreaseAllowance(address,uint256)',
        `Spender: ${report.payload.spender}`,
        `Delta: -${report.payload.amountDelta}`,
      ];
    case 'nft_setApprovalForAll':
      return [
        'Detected: setApprovalForAll(address,bool) [ERC-721 / ERC-1155]',
        `Operator: ${report.payload.operator}`,
        `Approved: ${report.payload.approved ? 'yes' : 'no'}`,
        `ERC-721 approve-all: ${report.payload.isApproveAll ? 'yes' : 'no'}`,
        `ERC-1155 approve-all: ${report.payload.isApproveAll ? 'yes' : 'no'}`,
      ];
    case 'abi_call':
      return [
        `Detected: ${report.payload.signature} [via ABI]`,
        ...report.payload.args.map(
          (arg) => `${arg.name} (${arg.type}): ${formatAbiValue(arg.value)}`
        ),
      ];
    case 'solana_tx': {
      const skeleton = report.payload;
      const lines = [
        `Detected: Solana transaction (${skeleton.version})`,
        `Fee payer: ${skeleton.feePayer ?? 'unknown'}`,
        `Recent blockhash: ${skeleton.recentBlockhash}`,
        `Signatures: ${skeleton.signatures.length}`,
        `Account keys: ${skeleton.accountKeys.length}`,
        `Instructions: ${skeleton.instructions.length}`,
      ];
      skeleton.instructions.forEach((ix, index) => {
        lines.push(
          `  [${index}] program=${ix.programId} accounts=${ix.accounts.length} data=${ix.dataHex}`
        );
      });
      return lines;
    }
    case 'plugin_decode':
      return [
        `Detected: ${report.payload.chain} via plugin ${report.payload.pluginId}`,
        `Summary: ${report.payload.summary}`,
      ];
  }
}

/** CLI-style analysis lines for a decoded report (header plus footer). */
export function formatPlainTextReport(report: JsonReport): string[] {
  return [...formatDetectedHeader(report), ...formatReportFooter(report)];
}

/**
 * One greppable line for CI logs: the report severity, the number of risks,
 * then their ids. A clean report is `info 0 risks`. A payload no decoder
 * claims is `unknown, not checked`.
 */
export function formatSummaryLine(report: JsonReport | null): string {
  if (!report) return 'unknown, not checked';
  const count = report.risks.length;
  const noun = count === 1 ? 'risk' : 'risks';
  const head = `${report.severity} ${count} ${noun}`;
  return count === 0 ? head : `${head}: ${report.risks.join(', ')}`;
}

/**
 * Numbered `--summary` lines for a batch, then a totals line with the
 * worst severity and the combined risk count. Line 1 is the first payload.
 */
export function formatBatchSummaryLines(
  reports: readonly (JsonReport | null)[]
): string[] {
  const lines = reports.map(
    (report, index) => `${index + 1} ${formatSummaryLine(report)}`
  );
  const allRisks = reports.flatMap((report) => report?.risks ?? []);
  const n = reports.length;
  const reportNoun = n === 1 ? 'report' : 'reports';
  const riskCount = allRisks.length;
  const riskNoun = riskCount === 1 ? 'risk' : 'risks';
  const missed = reports.filter((report) => report == null).length;
  const tail = missed > 0 ? `, ${missed} not checked` : '';
  lines.push(
    `batch ${n} ${reportNoun}, worst ${highestSeverity(allRisks)}, ${riskCount} ${riskNoun}${tail}`
  );
  return lines;
}

/**
 * Plain-text analysis of every payload in a batch, each under a
 * `--- i/n ---` heading so logs stay readable when many txs are checked.
 */
export function formatBatchText(
  reports: readonly (JsonReport | null)[]
): string[] {
  const lines: string[] = [];
  const n = reports.length;
  reports.forEach((report, index) => {
    if (index > 0) lines.push('');
    lines.push(`--- ${index + 1}/${n} ---`);
    if (report) lines.push(...formatPlainTextReport(report));
    else {
      lines.push(
        'Unsupported or unknown transaction data for current decoders.'
      );
    }
  });
  return lines;
}

/**
 * One greppable line for `--diff --summary`: how many risks the candidate
 * adds, then their ids. A no-change diff is `added 0 risks`.
 */
export function formatDiffSummaryLine(addedRisks: readonly string[]): string {
  const count = addedRisks.length;
  const noun = count === 1 ? 'risk' : 'risks';
  const head = `added ${count} ${noun}`;
  return count === 0 ? head : `${head}: ${addedRisks.join(', ')}`;
}


/**
 * Lines for `--list-risks`: a heading with the count, then each severity
 * (highest first) with one `id: reason` line per risk. Severities with no
 * risks are left out.
 */
export function formatRiskList(risks: readonly RiskDetail[]): string[] {
  const noun = risks.length === 1 ? 'risk id' : 'risk ids';
  const lines = [`${risks.length} known ${noun} (use with --ignore, --ignore-file or --only)`];
  for (const severity of ['high', 'warn', 'info'] as const) {
    const group = risks.filter((r) => r.severity === severity);
    if (group.length === 0) continue;
    lines.push('', `${severity} (${group.length})`);
    for (const risk of group) lines.push(`  ${risk.id}: ${risk.reason}`);
  }
  return lines;
}

/**
 * Decode `input` the same way the JSON path does, then format it as
 * plain text. Returns null when no decoder claims the bytes.
 */
export function formatPlainTextAnalysis(
  input: string,
  options?: ReportOptions
): string[] | null {
  const report = generateJsonReportFromAny(input, options);
  if (!report) return null;
  return formatPlainTextReport(report);
}

/** One `Chain ID: …` line, or `Chain ID: unknown` when it cannot be parsed. */
export function formatChainIdLine(raw: string): string {
  try {
    const signed = decodeTypedData(raw);
    if (signed) return `Chain ID: ${signed.domain.chainId ?? 'unknown'}`;
    const parsed = extractDataAndChainIdFromRawTx(raw);
    if (parsed && parsed.chainId != null) {
      return `Chain ID: ${parsed.chainId.toString()}`;
    }
  } catch {
    // Malformed typed-prefix bytes are not a readable chain id.
  }
  return 'Chain ID: unknown';
}

/**
 * Plain-text `--fees` output. Throws on a malformed type-2 payload, matching
 * the previous CLI behaviour so e2e error tests stay stable.
 */
export function formatFeeAnalysis(
  raw: string,
  includeChainId: boolean
): string[] {
  const fees = parseEip1559Fees(raw);
  const lines: string[] = [];
  if (fees) {
    lines.push('Detected: EIP-1559 raw transaction');
    lines.push(`Gas limit: ${fees.gasLimit.toString()}`);
    lines.push(
      `Max priority fee per gas: ${fees.maxPriorityFeePerGas.toString()} wei`
    );
    lines.push(`Max fee per gas: ${fees.maxFeePerGas.toString()} wei`);
    if (includeChainId) {
      try {
        const parsed = extractDataAndChainIdFromRawTx(raw);
        if (parsed && parsed.txType === 'eip1559') {
          lines.push(`Chain ID: ${parsed.chainId.toString()}`);
        } else {
          lines.push('Chain ID: unknown');
        }
      } catch {
        lines.push('Chain ID: unknown');
      }
    }
    return lines;
  }
  lines.push('No EIP-1559 fee fields found in input.');
  if (includeChainId) {
    lines.push(formatChainIdLine(raw));
  }
  return lines;
}
