import type { JsonReport, ReportOptions } from './report';
import { BLOCKLISTED_SPENDER_RISK, lookupBlockLabel } from './config';
import { PHISHING_SPENDER_RISK, lookupPhishingEntry } from './evm/phishing';
import { describeRisks, highestSeverity } from './risks';

/** Which list an address was found on. */
export type AddressListName = 'block' | 'phishing';

/** An address in the transaction that is on the block list or phishing list. */
export type ListedAddress = {
  /**
   * Where it sits, for example `calls[1].target`. Field names are the ones in
   * the report payload, and `transaction.to` is the target of a raw tx.
   */
  path: string;
  /** Lowercase 0x-prefixed address. */
  address: string;
  list: AddressListName;
  /** The label from the list, or the address itself when it has none. */
  label: string;
};

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNestedReport(value: Record<string, unknown>): boolean {
  return 'type' in value && 'risks' in value && isObject(value.payload);
}

/**
 * Payload fields to leave out because the call takes something away from the
 * address in them. Revoking a drainer's approval is the right thing to do and
 * must not look like a new problem.
 */
function harmlessFields(report: JsonReport): readonly string[] {
  switch (report.type) {
    case 'erc20_approve':
      return report.payload.amount === '0' ? ['spender'] : [];
    case 'erc20_permit':
      return report.payload.value === '0' ? ['spender'] : [];
    case 'erc20_increaseAllowance':
      return report.payload.amountDelta === '0' ? ['spender'] : [];
    case 'erc20_decreaseAllowance':
      return ['spender'];
    case 'nft_setApprovalForAll':
      return report.payload.approved ? [] : ['operator'];
    case 'erc721_approve':
      return report.payload.operator ===
        '0x0000000000000000000000000000000000000000'
        ? ['operator']
        : [];
    case 'permit2':
      return report.payload.amount === '0' &&
        report.payload.allowances.every((item) => item.amount === '0')
        ? ['spender', 'to']
        : [];
    case 'typed_data':
      return report.payload.grants.every((item) => item.amount === '0') ? ['grants'] : [];
    case 'safe_change':
      // Taking a role away from a listed address is the fix, not a problem.
      return ['removed'];
    case 'native_transfer':
      // A zero-value send with no calldata only uses up a nonce.
      return report.payload.value === '0' ? ['to'] : [];
    default:
      return [];
  }
}

type Visit = (path: string, address: string) => void;

function walk(value: unknown, path: string, visit: Visit): void {
  if (typeof value === 'string') {
    if (ADDRESS.test(value)) visit(path, value.toLowerCase());
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, visit));
    return;
  }
  if (!isObject(value)) return;
  if (isNestedReport(value)) {
    walkReport(value as unknown as JsonReport, path, visit);
    return;
  }
  walkFields(value, path, [], visit);
}

function walkFields(
  record: Record<string, unknown>,
  path: string,
  skip: readonly string[],
  visit: Visit
): void {
  for (const [key, value] of Object.entries(record)) {
    if (skip.includes(key)) continue;
    walk(value, path === '' ? key : `${path}.${key}`, visit);
  }
}

function walkReport(report: JsonReport, path: string, visit: Visit): void {
  walkFields(report.payload, path, harmlessFields(report), visit);
}

/**
 * Every address in `report`, nested calls included, that is on the block list
 * or the phishing list. It walks the payload instead of naming the fields of
 * each report type, so a new decoder is covered without a change here.
 */
export function findListedAddresses(
  report: JsonReport,
  options?: ReportOptions,
  target?: string | null
): ListedAddress[] {
  const found: ListedAddress[] = [];
  const visit: Visit = (path, address) => {
    const blocked = lookupBlockLabel(address, options?.lists);
    if (blocked !== undefined) {
      found.push({ path, address, list: 'block', label: blocked });
    }
    const entry = lookupPhishingEntry(address, options?.phishingIndex);
    if (entry) {
      found.push({ path, address, list: 'phishing', label: entry.label });
    }
  };
  if (target) visit('transaction.to', target.toLowerCase());
  walkReport(report, '', visit);
  return found;
}

/**
 * Attach the listed addresses to a report and raise the matching risks.
 * `target` is the `to` of a raw transaction, which calldata does not hold.
 */
export function withListedAddresses(
  report: JsonReport,
  options?: ReportOptions,
  target?: string | null
): JsonReport {
  const listedAddresses = findListedAddresses(report, options, target);
  if (listedAddresses.length === 0) return report;
  const risks = [...report.risks];
  const raise = (list: AddressListName, id: string): void => {
    if (!risks.includes(id) && listedAddresses.some((item) => item.list === list)) {
      risks.push(id);
    }
  };
  raise('block', BLOCKLISTED_SPENDER_RISK);
  raise('phishing', PHISHING_SPENDER_RISK);
  return {
    ...report,
    risks,
    riskDetails: describeRisks(risks),
    severity: highestSeverity(risks),
    listedAddresses,
  } as JsonReport;
}

/** `calls[1].target 0xbad…: phishing list (seed_drainer_primary)` */
export function formatListedAddressLine(item: ListedAddress): string {
  const label = item.label === item.address ? '' : ` (${item.label})`;
  return `${item.path} ${item.address}: ${item.list} list${label}`;
}
