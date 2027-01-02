import { decodeFunctionData, parseAbi, toFunctionSelector } from 'viem';
import type { AbiFunction } from 'viem';
import { isZeroAddress } from './hex';

/**
 * Calls a Safe makes to itself to change who controls it. Every one of them
 * is guarded by `authorized`, so on a real Safe they only work as the inner
 * call of a transaction the owners signed, or one a module sent.
 *
 * None of them moves a token, which is what makes them easy to sign without
 * a second look: the loss comes in a later transaction.
 */

/** Adds, removes, or replaces an owner, or changes how many must sign. */
export const SAFE_SIGNERS_CHANGED_RISK = 'safe_signers_changed';
/** Leaves the Safe with a threshold of one. */
export const SAFE_SINGLE_SIGNATURE_RISK = 'safe_single_signature';
/** Enables a module, which can move everything without an owner signing. */
export const SAFE_MODULE_ENABLED_RISK = 'safe_module_enabled';
/** Sets or removes a guard, the contract that can refuse a transaction. */
export const SAFE_GUARD_CHANGED_RISK = 'safe_guard_changed';
/** Sets the contract that answers for the Safe when it is asked to sign. */
export const SAFE_FALLBACK_HANDLER_RISK = 'safe_fallback_handler';

export type SafeChangeAction =
  | 'add_owner'
  | 'remove_owner'
  | 'swap_owner'
  | 'change_threshold'
  | 'enable_module'
  | 'disable_module'
  | 'set_guard'
  | 'set_module_guard'
  | 'set_fallback_handler';

export type SafeChangeDecoded = {
  action: SafeChangeAction;
  signature: string;
  /** The address that gains a role. Null when the call only takes one away. */
  added: string | null;
  /** The address that loses its role, when the call names it. */
  removed: string | null;
  /** Signatures needed afterwards. Null when the call leaves it alone. */
  threshold: bigint | null;
};

type Parts = Pick<SafeChangeDecoded, 'added' | 'removed' | 'threshold'>;

const NOTHING: Parts = { added: null, removed: null, threshold: null };

/** Zero means "none" for a guard or a handler, so nobody gains the role. */
function unlessZero(address: string): string | null {
  return isZeroAddress(address) ? null : address;
}

/**
 * Owners and modules are linked lists, so removing one also names the entry
 * before it. That address keeps its role, so it is not reported.
 */
const CHANGES: ReadonlyArray<{
  action: SafeChangeAction;
  text: string;
  read: (args: readonly unknown[]) => Parts;
}> = [
  {
    action: 'add_owner',
    text: 'function addOwnerWithThreshold(address owner, uint256 _threshold)',
    read: ([owner, threshold]) => ({
      added: owner as string,
      removed: null,
      threshold: threshold as bigint,
    }),
  },
  {
    action: 'remove_owner',
    text: 'function removeOwner(address prevOwner, address owner, uint256 _threshold)',
    read: ([, owner, threshold]) => ({
      added: null,
      removed: owner as string,
      threshold: threshold as bigint,
    }),
  },
  {
    action: 'swap_owner',
    text: 'function swapOwner(address prevOwner, address oldOwner, address newOwner)',
    read: ([, oldOwner, newOwner]) => ({
      added: newOwner as string,
      removed: oldOwner as string,
      threshold: null,
    }),
  },
  {
    action: 'change_threshold',
    text: 'function changeThreshold(uint256 _threshold)',
    read: ([threshold]) => ({ ...NOTHING, threshold: threshold as bigint }),
  },
  {
    action: 'enable_module',
    text: 'function enableModule(address module)',
    read: ([module]) => ({ ...NOTHING, added: module as string }),
  },
  {
    action: 'disable_module',
    text: 'function disableModule(address prevModule, address module)',
    read: ([, module]) => ({ ...NOTHING, removed: module as string }),
  },
  {
    action: 'set_guard',
    text: 'function setGuard(address guard)',
    read: ([guard]) => ({ ...NOTHING, added: unlessZero(guard as string) }),
  },
  {
    action: 'set_module_guard',
    text: 'function setModuleGuard(address moduleGuard)',
    read: ([guard]) => ({ ...NOTHING, added: unlessZero(guard as string) }),
  },
  {
    action: 'set_fallback_handler',
    text: 'function setFallbackHandler(address handler)',
    read: ([handler]) => ({ ...NOTHING, added: unlessZero(handler as string) }),
  },
];

const BY_SELECTOR = new Map(
  CHANGES.map((change) => {
    const item = parseAbi([change.text])[0] as AbiFunction;
    const signature = `${item.name}(${item.inputs.map((input) => input.type).join(',')})`;
    return [toFunctionSelector(item), { ...change, item, signature }] as const;
  })
);

/** Selectors this decoder claims. */
export const SAFE_CHANGE_SELECTORS: readonly string[] = [...BY_SELECTOR.keys()];

/**
 * Decode a call that changes a Safe's owners, threshold, modules, guard, or
 * fallback handler. Returns null for any other calldata, and throws when the
 * selector matches but the arguments do not decode.
 */
export function decodeSafeChange(data: string): SafeChangeDecoded | null {
  const change = BY_SELECTOR.get(data.slice(0, 10).toLowerCase() as `0x${string}`);
  if (!change) return null;
  const { args } = decodeFunctionData({
    abi: [change.item],
    data: data as `0x${string}`,
  });
  const parts = change.read(args ?? []);
  return {
    action: change.action,
    signature: change.signature,
    added: parts.added?.toLowerCase() ?? null,
    removed: parts.removed?.toLowerCase() ?? null,
    threshold: parts.threshold,
  };
}

/**
 * Risk ids for a change. `trusted` is true when the address that gains the
 * role is on the user's allow list: a module, guard, or handler they already
 * vetted is quiet. A change of signers is reported either way, because how
 * many must sign matters as much as who.
 */
export function safeChangeRisks(change: SafeChangeDecoded, trusted = false): string[] {
  switch (change.action) {
    case 'add_owner':
    case 'remove_owner':
    case 'swap_owner':
    case 'change_threshold':
      return change.threshold === 1n
        ? [SAFE_SIGNERS_CHANGED_RISK, SAFE_SINGLE_SIGNATURE_RISK]
        : [SAFE_SIGNERS_CHANGED_RISK];
    case 'enable_module':
      return trusted ? [] : [SAFE_MODULE_ENABLED_RISK];
    case 'set_guard':
    case 'set_module_guard':
      return trusted ? [] : [SAFE_GUARD_CHANGED_RISK];
    case 'set_fallback_handler':
      return trusted || change.added === null ? [] : [SAFE_FALLBACK_HANDLER_RISK];
    case 'disable_module':
      return [];
  }
}

const ACTION_WORDS: Record<SafeChangeAction, string> = {
  add_owner: 'add owner',
  remove_owner: 'remove owner',
  swap_owner: 'replace owner',
  change_threshold: 'change threshold',
  enable_module: 'enable module',
  disable_module: 'disable module',
  set_guard: 'set guard',
  set_module_guard: 'set module guard',
  set_fallback_handler: 'set fallback handler',
};

/** One line in words, for example `add owner 0xabc…, 1 signature needed`. */
export function describeSafeChange(change: {
  action: SafeChangeAction;
  added: string | null;
  removed: string | null;
  threshold: string | bigint | null;
}): string {
  const { action, added, removed, threshold } = change;
  const words = ACTION_WORDS[action];
  const needed =
    threshold === null
      ? null
      : `${threshold} signature${String(threshold) === '1' ? '' : 's'} needed`;
  if (action === 'change_threshold') return `${words}: ${needed}`;
  const who =
    added !== null && removed !== null
      ? `${removed} with ${added}`
      : (added ?? removed ?? 'to none');
  return needed === null ? `${words} ${who}` : `${words} ${who}, ${needed}`;
}
