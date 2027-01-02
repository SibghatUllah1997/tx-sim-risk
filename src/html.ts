import type { TxDiff } from './diff';
import {
  formatAtaLine,
  formatCpiLine,
  formatSplTokenLine,
  type JsonReport,
} from './report';
import type { SimulationSnapshot } from './sim';
import { formatLiveCallLine } from './evm/liveCall';
import { describeSafeChange } from './evm/safeChange';
import { formatUncheckedLine } from './coverage';
import { formatListedAddressLine } from './listedAddresses';
import { highestSeverity } from './risks';
import { formatSystemLine } from './solana/system';

const HTML_ESCAPES: Readonly<Record<string, string>> = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

/** Escape text for safe use in HTML element content and quoted attributes. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]!);
}

function formatValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value, (_k, v) =>
    typeof v === 'bigint' ? v.toString() : v
  );
}

function row(label: string, value: string): string {
  return `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`;
}

function payloadRows(report: JsonReport): string[] {
  if (report.type === 'erc721_approve') {
    const payload = report.payload;
    const rows = [
      row('operator', payload.operator),
      row('tokenId', payload.tokenId),
      row('classifiedBy', payload.classifiedBy),
    ];
    if (payload.collection) rows.push(row('collection', payload.collection));
    if (payload.collectionLabel) {
      rows.push(
        row(
          'collectionLabel',
          `${payload.collectionLabel.name} (${payload.collectionLabel.kind})`
        )
      );
    }
    return rows;
  }
  if (report.type === 'abi_call') {
    const { functionName, signature, selector, standards, args } =
      report.payload;
    return [
      row('function', functionName),
      row('signature', signature),
      row('selector', selector),
      row('standards', standards.join(', ')),
      ...args.map((arg) => row(`${arg.name} (${arg.type})`, formatValue(arg.value))),
    ];
  }
  if (report.type === 'native_transfer') {
    const payload = report.payload;
    return [
      row('txType', payload.txType),
      row('chainId', payload.chainId ?? 'unknown'),
      row('to', payload.to ?? 'contract creation'),
      row('value (wei)', payload.value),
      row('recipientKind', payload.recipientKind ?? 'n/a'),
      row(
        'recipientLabel',
        payload.recipientLabel
          ? `${payload.recipientLabel.name} (${payload.recipientLabel.kind})`
          : ''
      ),
    ];
  }
  if (report.type === 'typed_data') {
    const payload = report.payload;
    const { domain } = payload;
    return [
      row('kind', payload.kind),
      row('primaryType', payload.primaryType),
      row('domain', domain.name ?? 'unnamed'),
      row('contract', domain.verifyingContract ?? 'not named'),
      row('chainId', domain.chainId ?? 'not named'),
      row('digest', payload.digest),
      ...payload.grants.map((grant, index) =>
        row(
          `grant ${index}`,
          `${grant.kind} spender=${grant.spender} token=${grant.token ?? 'unnamed'} ${grant.tokenId === null ? `amount=${grant.amount}` : `id=${grant.tokenId}`} ${grant.hasNoExpiry ? 'never expires' : `until=${grant.expiration ?? grant.deadline}`}`
        )
      ),
      ...payload.orders.map((order, index) =>
        row(
          `order ${index}`,
          `${order.path ? `${order.path} ` : ''}offerer=${order.offerer} offer=${order.offer.length} consideration=${order.consideration.length} paysOfferer=${order.paysOfferer ? 'yes' : 'no'}`
        )
      ),
      ...(payload.payment
        ? [
            row(
              'payment',
              `to=${payload.payment.to} token=${payload.payment.token ?? 'unnamed'} amount=${payload.payment.amount} until=${payload.payment.validBefore} submitter=${payload.payment.submitter}`
            ),
          ]
        : []),
      ...(payload.safeTx ? payloadRows(payload.safeTx) : []),
      row('not signed', payload.unsignedFields.join(', ')),
    ];
  }
  if (report.type === 'unknown_call') {
    const payload = report.payload;
    return [
      row('txType', payload.txType),
      row('chainId', payload.chainId ?? 'unknown'),
      row('to', payload.to ?? 'contract creation'),
      row('selector', payload.selector ?? 'none'),
      row('value (wei)', payload.value),
      row('targetKind', payload.targetKind ?? 'n/a'),
      row(
        'targetLabel',
        payload.targetLabel
          ? `${payload.targetLabel.name} (${payload.targetLabel.kind})`
          : ''
      ),
    ];
  }
  if (report.type === 'universal_router') {
    const payload = report.payload;
    return [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row('deadline', payload.deadline ?? ''),
      row('commands', String(payload.commands.length)),
      ...payload.commands.map((command) =>
        row(
          `command ${command.index}`,
          `${command.kind}${command.allowRevert ? ' allowRevert' : ''}${command.spender ? ` spender=${command.spender}` : ''}${command.recipient ? ` recipient=${command.recipient}` : ''} type=${command.innerReport?.type ?? 'none'} risks=${(command.innerReport?.risks ?? []).join(',')}`
        )
      ),
    ];
  }
  if (report.type === 'oneinch') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row('amount', payload.amount ?? ''),
      row('minReturn', payload.minReturn ?? ''),
    ];
    if (payload.executor) rows.push(row('executor', payload.executor));
    if (payload.srcToken) {
      rows.push(
        row(
          'srcToken',
          `${payload.srcToken}${payload.srcIsEth ? ' (native ETH)' : ''}`
        )
      );
    }
    if (payload.dstToken) {
      rows.push(
        row(
          'dstToken',
          `${payload.dstToken}${payload.dstIsEth ? ' (native ETH)' : ''}`
        )
      );
    }
    if (payload.dstReceiver) rows.push(row('dstReceiver', payload.dstReceiver));
    if (payload.recipient) rows.push(row('recipient', payload.recipient));
    if (payload.clipperExchange) {
      rows.push(row('clipperExchange', payload.clipperExchange));
    }
    if (payload.pools.length > 0) {
      rows.push(row('pools', String(payload.pools.length)));
    }
    rows.push(
      row(
        'permit',
        payload.permitReport
          ? `${payload.permitReport.type} risks=${payload.permitReport.risks.join(',')}`
          : payload.permit === '0x'
            ? 'none'
            : payload.permitDepthLimited
              ? 'not analyzed (depth limit)'
              : 'unknown'
      )
    );
    rows.push(
      row(
        'executor data',
        payload.executorReport
          ? `${payload.executorReport.type} risks=${payload.executorReport.risks.join(',')}`
          : payload.executorData === '0x'
            ? 'none'
            : payload.executorDepthLimited
              ? 'not analyzed (depth limit)'
              : 'unknown'
      )
    );
    return rows;
  }
  if (report.type === 'zeroex') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
    ];
    if (payload.inputToken) {
      rows.push(
        row(
          'inputToken',
          `${payload.inputToken}${payload.inputIsEth ? ' (native ETH)' : ''}`
        )
      );
    }
    if (payload.outputToken) {
      rows.push(
        row(
          'outputToken',
          `${payload.outputToken}${payload.outputIsEth ? ' (native ETH)' : ''}`
        )
      );
    }
    if (payload.inputTokenAmount != null) {
      rows.push(row('amount', payload.inputTokenAmount));
    }
    if (payload.minOutputTokenAmount != null) {
      rows.push(row('minReturn', payload.minOutputTokenAmount));
    }
    if (payload.signer) rows.push(row('signer', payload.signer));
    if (payload.maker) rows.push(row('maker', payload.maker));
    if (payload.taker) rows.push(row('taker', payload.taker));
    if (payload.feeRecipient) {
      rows.push(row('feeRecipient', payload.feeRecipient));
    }
    if (payload.takerTokenFillAmount != null) {
      rows.push(row('fillAmount', payload.takerTokenFillAmount));
    }
    payload.transformations.forEach((item) => {
      rows.push(
        row(
          `transform ${item.index}`,
          `nonce=${item.deploymentNonce} type=${item.innerReport?.type ?? 'none'} risks=${(item.innerReport?.risks ?? []).join(',')}`
        )
      );
    });
    if (
      payload.variant === 'execute_meta_transaction' ||
      payload.variant === 'execute_meta_transaction_v2'
    ) {
      rows.push(
        row(
          'call data',
          payload.callReport
            ? `${payload.callReport.type} risks=${payload.callReport.risks.join(',')}`
            : payload.callData === '0x'
              ? 'none'
              : payload.callDepthLimited
                ? 'not analyzed (depth limit)'
                : 'unknown'
        )
      );
    }
    return rows;
  }
  if (report.type === 'seaport') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row('offerer', payload.offerer),
      row('orderKind', payload.orderKind),
      row('offer items', String(payload.offer.length)),
      row('consideration items', String(payload.consideration.length)),
    ];
    if (payload.basicRoute) rows.push(row('route', payload.basicRoute));
    if (payload.recipient) rows.push(row('recipient', payload.recipient));
    payload.consideration.forEach((item) => {
      rows.push(
        row(
          `consideration ${item.index}`,
          `${item.itemKind} ${item.startAmount} -> ${item.recipient}`
        )
      );
    });
    rows.push(
      row(
        'extra data',
        payload.extraReport
          ? `${payload.extraReport.type} risks=${payload.extraReport.risks.join(',')}`
          : payload.extraData === '0x'
            ? 'none'
            : payload.extraDepthLimited
              ? 'not analyzed (depth limit)'
              : 'unknown'
      )
    );
    return rows;
  }
  if (report.type === 'looksrare') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row('fills', String(payload.fills.length)),
    ];
    if (payload.affiliate !== '0x0000000000000000000000000000000000000000') {
      rows.push(row('affiliate', payload.affiliate));
    }
    if (payload.isAtomic != null) {
      rows.push(row('atomic', payload.isAtomic ? 'yes' : 'no'));
    }
    payload.fills.forEach((fill) => {
      rows.push(
        row(
          `fill ${fill.index}`,
          `${fill.maker.quoteKind} ${fill.maker.strategyKind} price=${fill.maker.price} -> ${fill.taker.recipient}`
        )
      );
      const extra = fill.taker.additionalReport || fill.maker.additionalReport;
      const limited =
        fill.taker.additionalDepthLimited || fill.maker.additionalDepthLimited;
      rows.push(
        row(
          `fill ${fill.index} additional parameters`,
          extra
            ? `${extra.type} risks=${extra.risks.join(',')}`
            : fill.taker.additionalParameters === '0x' &&
                fill.maker.additionalParameters === '0x'
              ? 'none'
              : limited
                ? 'not analyzed (depth limit)'
                : 'unknown'
        )
      );
    });
    return rows;
  }
  if (report.type === 'blur') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
    ];
    for (const side of [payload.sell, payload.buy]) {
      rows.push(
        row(
          side.role,
          `${side.order.sideKind} price=${side.order.price} token=${side.order.tokenId} trader=${side.order.trader}`
        )
      );
      const extra = side.order.extraParamsReport || side.extraSignatureReport;
      const limited =
        side.order.extraParamsDepthLimited || side.extraSignatureDepthLimited;
      rows.push(
        row(
          `${side.role} extra data`,
          extra
            ? `${extra.type} risks=${extra.risks.join(',')}`
            : side.order.extraParams === '0x' && side.extraSignature === '0x'
              ? 'none'
              : limited
                ? 'not analyzed (depth limit)'
                : 'unknown'
        )
      );
    }
    return rows;
  }
  if (report.type === 'sudoswap') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row('direction', payload.direction),
    ];
    payload.swaps.forEach((swap, index) => {
      const what =
        swap.nftIds.length > 0
          ? `ids=${swap.nftIds.join(',')}`
          : `items=${swap.numItems ?? '0'}`;
      rows.push(row(`pair ${index}`, `${swap.pair} ${what}`));
    });
    for (const [name, item] of [
      ['nft recipient', payload.nftRecipient],
      ['eth recipient', payload.ethRecipient],
      ['payment recipient', payload.tokenRecipient],
    ] as const) {
      if (item) rows.push(row(name, item.address));
    }
    if (payload.minOutput != null) rows.push(row('minimum output', payload.minOutput));
    if (payload.inputAmount != null) rows.push(row('input amount', payload.inputAmount));
    rows.push(row('deadline', payload.deadline));
    return rows;
  }
  if (report.type === 'uniswap_v2') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row(
        'action',
        payload.action === 'swap'
          ? 'swap'
          : payload.action === 'add_liquidity'
            ? 'add liquidity'
            : 'remove liquidity'
      ),
    ];
    if (payload.side != null) {
      rows.push(
        row('side', payload.side === 'exact_in' ? 'exact in' : 'exact out')
      );
    }
    if (payload.tokenInIsEth) rows.push(row('pays', 'native ETH'));
    if (payload.tokenOutIsEth) rows.push(row('receives', 'native ETH'));
    if (payload.supportsFeeOnTransfer) rows.push(row('fee-on-transfer', 'yes'));
    if (payload.usesPermit) rows.push(row('permit', 'yes'));
    payload.path.forEach((token, index) => {
      const label = token.label ? ` (${token.label.name})` : '';
      rows.push(row(`path ${index}`, `${token.address}${label}`));
    });
    if (payload.tokenA) {
      const label = payload.tokenA.label ? ` (${payload.tokenA.label.name})` : '';
      rows.push(row('token A', `${payload.tokenA.address}${label}`));
    }
    if (payload.tokenB) {
      const label = payload.tokenB.label ? ` (${payload.tokenB.label.name})` : '';
      rows.push(row('token B', `${payload.tokenB.address}${label}`));
    }
    rows.push(row('recipient', payload.to));
    if (payload.amountIn != null) rows.push(row('amount in', payload.amountIn));
    if (payload.amountOutMin != null) {
      rows.push(row('minimum output', payload.amountOutMin));
    }
    if (payload.amountOut != null) rows.push(row('amount out', payload.amountOut));
    if (payload.amountInMax != null) {
      rows.push(row('maximum input', payload.amountInMax));
    }
    if (payload.amountADesired != null) {
      rows.push(row('amount A desired', payload.amountADesired));
    }
    if (payload.amountBDesired != null) {
      rows.push(row('amount B desired', payload.amountBDesired));
    }
    if (payload.amountAMin != null) {
      rows.push(row('amount A min', payload.amountAMin));
    }
    if (payload.amountBMin != null) {
      rows.push(row('amount B min', payload.amountBMin));
    }
    if (payload.liquidity != null) rows.push(row('liquidity', payload.liquidity));
    if (payload.approveMax != null) {
      rows.push(row('approve max', payload.approveMax ? 'yes' : 'no'));
    }
    rows.push(row('deadline', payload.deadline));
    return rows;
  }
  if (report.type === 'uniswap_v3') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row(
        'router',
        payload.abiFamily === 'swap_router' ? 'SwapRouter' : 'SwapRouter02'
      ),
      row(
        'action',
        payload.action === 'swap'
          ? 'swap'
          : payload.action === 'unwrap_weth'
            ? 'unwrap WETH'
            : payload.action === 'sweep_token'
              ? 'sweep token'
              : 'refund ETH'
      ),
    ];
    if (payload.side != null) {
      rows.push(
        row('side', payload.side === 'exact_in' ? 'exact in' : 'exact out')
      );
    }
    if (payload.action === 'swap') {
      rows.push(row('pool', payload.isSingle ? 'single' : 'multi-hop'));
    }
    const named = (token: { address: string; label: { name: string } | null }) =>
      token.label ? `${token.address} (${token.label.name})` : token.address;
    if (payload.tokenIn) rows.push(row('token in', named(payload.tokenIn)));
    if (payload.tokenOut) rows.push(row('token out', named(payload.tokenOut)));
    if (payload.token) rows.push(row('token', named(payload.token)));
    payload.path.forEach((token, index) => {
      const fee = payload.fees[index];
      const label = fee != null ? `path ${index} fee=${fee}` : `path ${index}`;
      rows.push(row(label, named(token)));
    });
    if (payload.action !== 'refund_eth') {
      rows.push(row('recipient', payload.recipient));
    }
    if (payload.amountIn != null) rows.push(row('amount in', payload.amountIn));
    if (payload.amountOutMin != null) {
      rows.push(row('minimum output', payload.amountOutMin));
    }
    if (payload.amountOut != null) rows.push(row('amount out', payload.amountOut));
    if (payload.amountInMax != null) {
      rows.push(row('maximum input', payload.amountInMax));
    }
    if (payload.sqrtPriceLimitX96 != null) {
      rows.push(row('sqrt price limit', payload.sqrtPriceLimitX96));
    }
    if (payload.feeBips != null) rows.push(row('fee bips', payload.feeBips));
    if (payload.feeRecipient) {
      rows.push(row('fee recipient', payload.feeRecipient));
    }
    if (payload.deadline != null) rows.push(row('deadline', payload.deadline));
    return rows;
  }
  if (report.type === 'cowswap') {
    const payload = report.payload;
    const rows = [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row('tokens', String(payload.tokens.length)),
      row('trades', String(payload.trades.length)),
      row('interactions', String(payload.interactions.length)),
    ];
    if (payload.orderUid) rows.push(row('orderUid', payload.orderUid));
    if (payload.signed != null) {
      rows.push(row('signed', payload.signed ? 'yes' : 'no'));
    }
    payload.trades.forEach((item) => {
      rows.push(
        row(
          `trade ${item.index}`,
          `${item.kind} ${item.signingScheme} sell=${item.sellAmount} buy=${item.buyAmount} receiver=${item.receiverIsOwner ? 'owner' : item.receiver}`
        )
      );
    });
    payload.interactions.forEach((item) => {
      rows.push(
        row(
          `interaction ${item.index}`,
          `${item.stage} target=${item.target} value=${item.value} type=${item.innerReport?.type ?? 'none'} risks=${(item.innerReport?.risks ?? []).join(',')}`
        )
      );
    });
    return rows;
  }
  if (report.type === 'safe_change') {
    const { action, signature, safe, added, addedKind, removed, threshold } =
      report.payload;
    const rows = [
      row('action', action),
      row('signature', signature),
      row('change', describeSafeChange(report.payload)),
    ];
    if (safe) rows.push(row('safe', safe));
    if (added) rows.push(row('added', added));
    if (addedKind) rows.push(row('addedKind', addedKind));
    if (removed) rows.push(row('removed', removed));
    if (threshold) rows.push(row('threshold', threshold));
    return rows;
  }
  if (report.type === 'safe_exec') {
    const payload = report.payload;
    return [
      row('variant', payload.variant),
      row('signature', payload.signature),
      row('to', payload.to),
      row('operation', payload.operation),
      row('value', payload.value),
      row('targetKind', payload.targetKind),
      row(
        'targetLabel',
        payload.targetLabel
          ? `${payload.targetLabel.name} (${payload.targetLabel.kind})`
          : ''
      ),
      row(
        'signatures',
        payload.signatureCount == null
          ? 'n/a'
          : String(payload.signatureCount)
      ),
      row(
        'inner',
        payload.innerReport
          ? `${payload.innerReport.type} risks=${payload.innerReport.risks.join(',')}`
          : payload.data === '0x'
            ? 'native transfer'
            : payload.depthLimited
              ? 'not analyzed (depth limit)'
              : 'unknown'
      ),
    ];
  }
  if (report.type === 'eip7702') {
    const payload = report.payload;
    return [
      row('chainId', payload.chainId),
      row('nonce', payload.nonce),
      row('to', payload.to ?? ''),
      row('value', payload.value),
      row('authorizations', String(payload.authorizations.length)),
      ...payload.authorizations.map((item, index) =>
        row(
          `authorization ${index}`,
          `delegate=${item.address} chainId=${item.chainId} ${item.isRevocation ? 'revoke' : item.isAnyChain ? 'any-chain' : 'chain-bound'} kind=${item.delegateKind}${item.delegateLabel ? ` label=${item.delegateLabel.name}` : ''}`
        )
      ),
      row(
        'inner',
        payload.innerReport
          ? `${payload.innerReport.type} risks=${payload.innerReport.risks.join(',')}`
          : 'none'
      ),
    ];
  }
  if (report.type === 'erc4337_userop') {
    const payload = report.payload;
    const rows = [
      row('version', payload.version),
      row('beneficiary', payload.beneficiary),
      row('ops', String(payload.ops.length)),
    ];
    payload.ops.forEach((op, opIndex) => {
      rows.push(
        row(
          `op ${opIndex}`,
          `sender=${op.sender} nonce=${op.nonce} paymaster=${op.paymaster ?? 'none'}`
        )
      );
      op.calls.forEach((call, callIndex) => {
        rows.push(
          row(
            `op ${opIndex} call ${callIndex}`,
            `target=${call.target ?? 'callData'} value=${call.value} type=${call.report?.type ?? 'unknown'} risks=${(call.report?.risks ?? []).join(',')}`
          )
        );
      });
    });
    return rows;
  }
  if (report.type === 'plugin_decode') {
    const { pluginId, chain, summary, fields } = report.payload;
    return [
      row('plugin', pluginId),
      row('chain', chain),
      row('summary', summary),
      ...Object.entries(fields).map(([key, value]) =>
        row(key, formatValue(value))
      ),
    ];
  }
  if (report.type === 'solana_tx') {
    const payload = report.payload;
    return [
      row('version', String(payload.version)),
      row('feePayer', payload.feePayer ?? ''),
      row('recentBlockhash', payload.recentBlockhash),
      row('signatures', String(payload.signatures.length)),
      row('accountKeys', payload.accountKeys.join(', ')),
      ...payload.instructions.map((ix, index) =>
        row(
          `instruction ${index}`,
          `${ix.programId} accounts=[${ix.accounts.join(', ')}] data=${ix.dataHex}`
        )
      ),
      ...payload.addressTableLookups.map((lookup, index) =>
        row(
          `lookup ${index}`,
          `${lookup.accountKey} writable=[${lookup.writableIndexes.join(',')}] readonly=[${lookup.readonlyIndexes.join(',')}]`
        )
      ),
      ...payload.associatedTokenAccounts.map((ata) =>
        row(`ata ${ata.instructionIndex}`, formatAtaLine(ata))
      ),
      ...payload.splTokenInstructions.map((spl) =>
        row(`spl ${spl.instructionIndex}`, formatSplTokenLine(spl))
      ),
      ...payload.systemInstructions.map((ix) =>
        row(`system ${ix.instructionIndex}`, formatSystemLine(ix))
      ),
      ...payload.suspiciousCpi.map((hit) =>
        row(`cpi ${hit.instructionIndex}`, formatCpiLine(hit))
      ),
    ];
  }
  return Object.entries(report.payload).map(([key, value]) =>
    row(key, formatValue(value))
  );
}

function simulationItems(sim: SimulationSnapshot): string[] {
  const items: string[] = [];
  for (const b of sim.balances) {
    items.push(`Balance delta (${b.account}): ${b.delta}`);
  }
  for (const a of sim.allowances) {
    const parts = [`Allowance ${a.mode} ${a.owner} -> ${a.spender}`];
    if (a.delta !== null) parts.push(`delta ${a.delta}`);
    if (a.newValue !== null) parts.push(`new value ${a.newValue}`);
    if (a.wouldRevert) parts.push('would revert');
    items.push(parts.join(', '));
  }
  for (const o of sim.operators) {
    items.push(`Operator (${o.operator}): ${o.approved ? 'granted' : 'revoked'}`);
  }
  for (const note of sim.notes) items.push(`Note: ${note}`);
  return items;
}

const STYLE = [
  'body{font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;color:#1b1b1b}',
  'table{border-collapse:collapse;width:100%}',
  'th,td{border:1px solid #ddd;padding:.4rem .6rem;text-align:left;vertical-align:top;word-break:break-all}',
  'th{background:#f6f6f6;width:30%}',
  '.sev{display:inline-block;padding:.1rem .5rem;border-radius:4px;color:#fff;font-weight:600}',
  '.sev-info{background:#2f6fb3}.sev-warn{background:#b7791f}.sev-high{background:#c53030}',
  'article{margin:1.75rem 0;padding-top:1rem;border-top:1px solid #ddd}',
  'article:first-of-type{border-top:0;padding-top:0}',
].join('');

export type HtmlReportExtras = {
  /**
   * Trusted markup inserted at the start of `<body>`. Callers must
   * HTML-escape any untrusted text before putting it here.
   */
  preambleHtml?: string;
};

/** Block-list and phishing-list hits, or an empty string when there are none. */
function listedHtml(report: JsonReport, heading: 'h2' | 'h3'): string {
  if (report.listedAddresses.length === 0) return '';
  const items = report.listedAddresses
    .map((item) => `<li>${escapeHtml(formatListedAddressLine(item))}</li>`)
    .join('');
  return `<${heading}>Listed addresses</${heading}>\n<ul>${items}</ul>`;
}

/** The calls nobody decoded, or an empty string when there are none. */
function uncheckedHtml(report: JsonReport, heading: 'h2' | 'h3'): string {
  if (report.unchecked.length === 0) return '';
  const items = report.unchecked
    .map((item) => `<li>${escapeHtml(formatUncheckedLine(item))}</li>`)
    .join('');
  return `<${heading}>Not checked</${heading}>\n<ul>${items}</ul>`;
}

/**
 * Render a JSON report as one self-contained HTML page: no scripts, no
 * external assets, and every dynamic value HTML-escaped.
 */
export function renderHtmlReport(
  report: JsonReport,
  title = 'tx-sim-risk report',
  extras?: HtmlReportExtras
): string {
  const sev = report.severity;
  const risks =
    report.riskDetails.length === 0
      ? '<p>No risks found.</p>'
      : `<ul>${report.riskDetails
          .map(
            (d) =>
              `<li><span class="sev sev-${d.severity}">${d.severity}</span> <code>${escapeHtml(d.id)}</code>: ${escapeHtml(d.reason)}</li>`
          )
          .join('')}</ul>`;
  const sim = simulationItems(report.simulation);
  const simHtml =
    sim.length === 0
      ? '<p>No simulated changes.</p>'
      : `<ul>${sim.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>`;

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${STYLE}</style>`,
    '</head>',
    '<body>',
    extras?.preambleHtml ? extras.preambleHtml : '',
    `<h1>${escapeHtml(title)}</h1>`,
    `<p>Type: <code>${escapeHtml(report.type)}</code> &middot; Severity: <span class="sev sev-${sev}">${sev}</span></p>`,
    '<h2>Details</h2>',
    `<table>${payloadRows(report).join('')}</table>`,
    '<h2>Risks</h2>',
    risks,
    listedHtml(report, 'h2'),
    uncheckedHtml(report, 'h2'),
    '<h2>Simulation</h2>',
    simHtml,
    report.liveCall
      ? `<h2>Live call</h2>\n<p>${escapeHtml(formatLiveCallLine(report.liveCall))}</p>`
      : '',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

function reportArticleInner(report: JsonReport): string[] {
  const risks =
    report.riskDetails.length === 0
      ? '<p>No risks found.</p>'
      : `<ul>${report.riskDetails
          .map(
            (d) =>
              `<li><span class="sev sev-${d.severity}">${d.severity}</span> <code>${escapeHtml(d.id)}</code>: ${escapeHtml(d.reason)}</li>`
          )
          .join('')}</ul>`;
  const sim = simulationItems(report.simulation);
  const simHtml =
    sim.length === 0
      ? '<p>No simulated changes.</p>'
      : `<ul>${sim.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>`;
  return [
    `<p>Type: <code>${escapeHtml(report.type)}</code> &middot; Severity: <span class="sev sev-${report.severity}">${report.severity}</span></p>`,
    '<h3>Details</h3>',
    `<table>${payloadRows(report).join('')}</table>`,
    '<h3>Risks</h3>',
    risks,
    listedHtml(report, 'h3'),
    uncheckedHtml(report, 'h3'),
    '<h3>Simulation</h3>',
    simHtml,
    report.liveCall
      ? `<h3>Live call</h3>\n<p>${escapeHtml(formatLiveCallLine(report.liveCall))}</p>`
      : '',
  ];
}

/**
 * One self-contained HTML page for a batch of reports. Unknown payloads
 * still get a numbered section so the page length matches the input list.
 */
export function renderHtmlBatch(
  reports: readonly (JsonReport | null)[],
  title = 'tx-sim-risk batch'
): string {
  const decoded = reports.filter((r): r is JsonReport => r != null);
  const worst = highestSeverity(decoded.flatMap((r) => r.risks));
  const n = reports.length;
  const reportNoun = n === 1 ? 'report' : 'reports';
  const articles = reports.map((report, index) => {
    if (!report) {
      return [
        '<article>',
        `<h2>${index + 1}. unknown</h2>`,
        '<p>Unsupported or unknown transaction data for current decoders.</p>',
        '</article>',
      ].join('\n');
    }
    return [
      '<article>',
      `<h2>${index + 1}. ${escapeHtml(report.type)}</h2>`,
      ...reportArticleInner(report),
      '</article>',
    ].join('\n');
  });
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${STYLE}</style>`,
    '</head>',
    '<body>',
    `<h1>${escapeHtml(title)}</h1>`,
    `<p>${n} ${reportNoun} &middot; Worst: <span class="sev sev-${worst}">${worst}</span></p>`,
    ...articles,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

function listOrNone(items: readonly string[]): string {
  if (items.length === 0) return '<p>None.</p>';
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
}

/** Standalone HTML page for a `--diff` comparison. */
export function renderHtmlTxDiff(
  diff: TxDiff,
  title = 'tx-sim-risk diff'
): string {
  const amountRows =
    diff.amountChanges.length === 0
      ? '<p>None.</p>'
      : `<table>${diff.amountChanges
          .map(
            (change) =>
              row(
                change.field,
                `${change.before ?? 'n/a'} -> ${change.after ?? 'n/a'}`
              )
          )
          .join('')}</table>`;
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${STYLE}</style>`,
    '</head>',
    '<body>',
    `<h1>${escapeHtml(title)}</h1>`,
    `<p>Type: <code>${escapeHtml(diff.baseline.type ?? 'unknown')}</code> -> <code>${escapeHtml(diff.candidate.type ?? 'unknown')}</code> &middot; Severity: ${escapeHtml(diff.baseline.severity ?? 'n/a')} -> ${escapeHtml(diff.candidate.severity ?? 'n/a')}</p>`,
    '<h2>Added risks</h2>',
    listOrNone(diff.addedRisks),
    '<h2>Removed risks</h2>',
    listOrNone(diff.removedRisks),
    '<h2>Added addresses</h2>',
    listOrNone(diff.addedAddresses.map((hit) => `${hit.role} ${hit.address}`)),
    '<h2>Removed addresses</h2>',
    listOrNone(diff.removedAddresses.map((hit) => `${hit.role} ${hit.address}`)),
    '<h2>Amount changes</h2>',
    amountRows,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
