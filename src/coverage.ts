import type { JsonReport } from './report';
import { describeRisks, highestSeverity, UNCHECKED_CALL_RISK } from './risks';
import { MULTICALL_DEPTH_LIMIT_RISK } from './evm/multicall';
import { UNCHECKED_SIGNATURE_RISK } from './evm/typedData';
import { isHarmlessSolanaProgram } from './solana/programs';
import { isSplSetupInstruction } from './solana/splToken';

/**
 * Why a nested call has no findings of its own.
 *
 * - `not_decoded`: no decoder claims its calldata.
 * - `too_deep`: it is nested past `MAX_MULTICALL_DEPTH`, so it was not opened.
 */
export type UncheckedReason = 'not_decoded' | 'too_deep';

/** A call, or a signed message, that none of the risk rules looked at. */
export type UncheckedCall = {
  /**
   * Where the call sits, for example `call[1]` or `op[0].call[2]`, or
   * `instruction[3]` in a Solana transaction.
   */
  path: string;
  reason: UncheckedReason;
  /** The contract it goes to, or the program on Solana. */
  target: string | null;
  /** First four bytes of the calldata, or null when it is shorter. */
  selector: string | null;
};

/** One report, or one missing report, inside a wrapper such as a multicall. */
type NestedPart = {
  path: string;
  target: string | null;
  data: string;
  report: JsonReport | null;
  depthLimited: boolean;
  /**
   * True for bytes a contract defines for itself (aggregator executor data,
   * marketplace `extraData`). They are worth decoding when they happen to be
   * a call, but failing to decode them does not mean a call was missed.
   */
  opaque: boolean;
};

function selectorOf(data: string): string | null {
  return data.length >= 10 ? data.slice(0, 10) : null;
}

/** Every nested report a wrapper carries, in the order the calls run. */
export function nestedParts(report: JsonReport): NestedPart[] {
  switch (report.type) {
    case 'multicall':
      return report.payload.calls
        .filter((call) => call.data !== '0x')
        .map((call) => ({
          path: `call[${call.index}]`,
          target: call.target,
          data: call.data,
          report: call.report,
          depthLimited: call.depthLimited,
          opaque: false,
        }));
    case 'erc4337_userop':
      return report.payload.ops.flatMap((op, opIndex) =>
        op.calls
          .filter((call) => call.data !== '0x')
          .map((call, index) => ({
            path: `op[${opIndex}].call[${index}]`,
            target: call.target,
            data: call.data,
            report: call.report,
            depthLimited: call.depthLimited,
            opaque: false,
          }))
      );
    case 'safe_exec': {
      const { to, data, innerReport, depthLimited } = report.payload;
      if (data === '0x') return [];
      return [
        { path: 'inner', target: to, data, report: innerReport, depthLimited, opaque: false },
      ];
    }
    case 'typed_data': {
      const { safeTx } = report.payload;
      if (!safeTx) return [];
      return [
        { path: 'safeTx', target: null, data: '0x', report: safeTx, depthLimited: false, opaque: false },
      ];
    }
    case 'eip7702': {
      const { to, data, innerReport } = report.payload;
      if (data === '0x') return [];
      return [
        { path: 'inner', target: to, data, report: innerReport, depthLimited: false, opaque: false },
      ];
    }
    case 'universal_router':
      return report.payload.commands
        .filter(
          (command) =>
            command.kind === 'unknown' ||
            command.innerReport != null ||
            command.depthLimited
        )
        .map((command) => ({
          path: `command[${command.index}]`,
          target: null,
          // Commands are a type byte plus ABI input, so there is no selector.
          data: '0x',
          report: command.innerReport,
          depthLimited: command.depthLimited,
          opaque: false,
        }));
    case 'cowswap':
      return report.payload.interactions
        .filter((item) => item.data !== '0x')
        .map((item) => ({
          path: `interaction[${item.index}]`,
          target: item.target,
          data: item.data,
          report: item.innerReport,
          depthLimited: item.depthLimited,
          opaque: false,
        }));
    case 'oneinch': {
      const { payload } = report;
      return [
        {
          path: 'permit',
          target: null,
          data: payload.permit,
          report: payload.permitReport,
          depthLimited: payload.permitDepthLimited,
          opaque: payload.permit === '0x',
        },
        {
          path: 'executor',
          target: null,
          data: '0x',
          report: payload.executorReport,
          depthLimited: payload.executorDepthLimited,
          opaque: true,
        },
      ];
    }
    case 'zeroex': {
      const { payload } = report;
      const parts: NestedPart[] = payload.transformations.map((item) => ({
        path: `transformation[${item.index}]`,
        target: null,
        data: item.data,
        report: item.innerReport,
        depthLimited: item.depthLimited,
        opaque: true,
      }));
      parts.push({
        path: 'call',
        target: null,
        data: payload.callData,
        report: payload.callReport,
        depthLimited: payload.callDepthLimited,
        opaque: payload.callData === '0x',
      });
      return parts;
    }
    case 'seaport':
      return [
        opaquePart('extraData', report.payload.extraReport, report.payload.extraDepthLimited),
      ];
    case 'looksrare':
      return report.payload.fills.flatMap((fill, index) => [
        opaquePart(
          `fill[${index}].taker`,
          fill.taker.additionalReport,
          fill.taker.additionalDepthLimited
        ),
        opaquePart(
          `fill[${index}].maker`,
          fill.maker.additionalReport,
          fill.maker.additionalDepthLimited
        ),
      ]);
    case 'blur':
      return (['sell', 'buy'] as const).flatMap((name) => {
        const side = report.payload[name];
        return [
          opaquePart(
            `${name}.extraParams`,
            side.order.extraParamsReport,
            side.order.extraParamsDepthLimited
          ),
          opaquePart(
            `${name}.extraSignature`,
            side.extraSignatureReport,
            side.extraSignatureDepthLimited
          ),
        ];
      });
    default:
      return [];
  }
}

function opaquePart(
  path: string,
  report: JsonReport | null,
  depthLimited: boolean
): NestedPart {
  return { path, target: null, data: '0x', report, depthLimited, opaque: true };
}

/**
 * Solana instructions no rule looked at. A program on the suspicious list is
 * left out, because the report already says not to run it.
 */
function uncheckedInstructions(
  payload: Extract<JsonReport, { type: 'solana_tx' }>['payload']
): UncheckedCall[] {
  const read = new Set([
    ...payload.splTokenInstructions.map((ix) => ix.instructionIndex),
    ...payload.systemInstructions.map((ix) => ix.instructionIndex),
    ...payload.associatedTokenAccounts
      .filter((ata) => ata.kind !== 'unknown')
      .map((ata) => ata.instructionIndex),
    ...payload.suspiciousCpi
      .filter((hit) => hit.role === 'invoked')
      .map((hit) => hit.instructionIndex),
  ]);
  return payload.instructions.flatMap((ix, index): UncheckedCall[] =>
    read.has(index) || isHarmlessSolanaProgram(ix.programId) || isSplSetupInstruction(ix)
      ? []
      : [
          {
            path: `instruction[${index}]`,
            reason: 'not_decoded',
            target: ix.programId || null,
            selector: null,
          },
        ]
  );
}

/** Calls anywhere below `report` that no risk rule looked at. */
export function findUncheckedCalls(report: JsonReport): UncheckedCall[] {
  if (report.type === 'unknown_call') {
    const { to, selector } = report.payload;
    return [{ path: 'transaction', reason: 'not_decoded', target: to, selector }];
  }
  if (report.type === 'solana_tx') return uncheckedInstructions(report.payload);
  if (report.type === 'typed_data' && !report.payload.safeTx) {
    const { kind, witnessType, domain } = report.payload;
    if (kind !== 'unknown' && witnessType === null) return [];
    return [
      {
        path: witnessType === null ? 'message' : `message witness ${witnessType}`,
        reason: 'not_decoded',
        target: domain.verifyingContract,
        selector: null,
      },
    ];
  }
  return nestedParts(report).flatMap((part): UncheckedCall[] => {
    if (part.report) {
      return part.report.unchecked.map((item) => ({
        ...item,
        path: `${part.path}.${item.path}`,
      }));
    }
    // Opaque bytes that hit the depth limit were never tried, so say so.
    if (part.opaque && !part.depthLimited) return [];
    return [
      {
        path: part.path,
        reason: part.depthLimited ? 'too_deep' : 'not_decoded',
        target: part.target,
        selector: selectorOf(part.data),
      },
    ];
  });
}

/**
 * Attach the unchecked calls to a finished report and raise a risk for them,
 * so a wrapper around a call nobody decoded cannot come out as "0 risks".
 */
export function withCoverage(report: JsonReport): JsonReport {
  const unchecked = findUncheckedCalls(report);
  if (unchecked.length === 0) return report;
  const risks = [...report.risks];
  const raise = (id: string): void => {
    if (!risks.includes(id)) risks.push(id);
  };
  if (unchecked.some((item) => item.reason === 'too_deep')) {
    raise(MULTICALL_DEPTH_LIMIT_RISK);
  }
  if (unchecked.some((item) => item.reason === 'not_decoded')) {
    raise(
      report.type === 'typed_data' && !report.payload.safeTx
        ? UNCHECKED_SIGNATURE_RISK
        : UNCHECKED_CALL_RISK
    );
  }
  return {
    ...report,
    risks,
    riskDetails: describeRisks(risks),
    severity: highestSeverity(risks),
    unchecked,
  } as JsonReport;
}

/** `call[1] to 0xabc… (0x12345678): no decoder for it` */
export function formatUncheckedLine(item: UncheckedCall): string {
  const target = item.target ? ` to ${item.target}` : '';
  const selector = item.selector ? ` (${item.selector})` : '';
  const why =
    item.reason === 'too_deep' ? 'nested too deep to follow' : 'no decoder for it';
  return `${item.path}${target}${selector}: ${why}`;
}
