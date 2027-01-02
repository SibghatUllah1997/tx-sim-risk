import { describe, expect, it } from 'vitest';
import { encodeFunctionData, encodePacked, parseAbi, size, type Hex } from 'viem';
import {
  assertValidReport,
  decodeSafeChange,
  describeSafeChange,
  diffReports,
  formatPlainTextReport,
  formatReportFooter,
  generateJsonReport,
  generateJsonReportFromAny,
  parseAddressLists,
  renderHtmlReport,
  SAFE_CHANGE_SELECTORS,
  type JsonReport,
  type ReportOptions,
} from '../src';

const SAFE: Hex = `0x${'5a'.repeat(20)}`;
const PREVIOUS: Hex = `0x${'0'.repeat(39)}1`;
const ALICE: Hex = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const BOB: Hex = '0xb0bb0bb0bb0bb0bb0bb0bb0bb0bb0bb0bb0bb0bb';
const DRAINER: Hex = '0xbad0000000000000000000000000000000000001';
const MULTI_SEND: Hex = '0x9641d764fc13c8b624c04430c7356c1c7c8102e2';
const ZERO: Hex = `0x${'0'.repeat(40)}`;

const ABI = parseAbi([
  'function addOwnerWithThreshold(address owner, uint256 _threshold)',
  'function removeOwner(address prevOwner, address owner, uint256 _threshold)',
  'function swapOwner(address prevOwner, address oldOwner, address newOwner)',
  'function changeThreshold(uint256 _threshold)',
  'function enableModule(address module)',
  'function disableModule(address prevModule, address module)',
  'function setGuard(address guard)',
  'function setModuleGuard(address moduleGuard)',
  'function setFallbackHandler(address handler)',
  'function transfer(address to, uint256 value)',
  'function multiSend(bytes transactions)',
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, bytes signatures)',
]);

const addOwner = (owner: Hex, threshold: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'addOwnerWithThreshold', args: [owner, threshold] });
const removeOwner = (owner: Hex, threshold: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'removeOwner', args: [PREVIOUS, owner, threshold] });
const swapOwner = (from: Hex, to: Hex): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'swapOwner', args: [PREVIOUS, from, to] });
const changeThreshold = (threshold: bigint): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'changeThreshold', args: [threshold] });
const enableModule = (module: Hex): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'enableModule', args: [module] });
const disableModule = (module: Hex): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'disableModule', args: [PREVIOUS, module] });
const setGuard = (guard: Hex): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'setGuard', args: [guard] });
const setModuleGuard = (guard: Hex): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'setModuleGuard', args: [guard] });
const setFallbackHandler = (handler: Hex): Hex =>
  encodeFunctionData({ abi: ABI, functionName: 'setFallbackHandler', args: [handler] });
const transfer = encodeFunctionData({ abi: ABI, functionName: 'transfer', args: [ALICE, 5n] });

/** What an owner sends: the Safe calling `to`, which is itself for a change. */
const exec = (data: Hex, to: Hex = SAFE, operation = 0): Hex =>
  encodeFunctionData({
    abi: ABI,
    functionName: 'execTransaction',
    args: [to, 0n, data, operation, 0n, 0n, 0n, ZERO, ZERO, `0x${'ab'.repeat(65)}`],
  });

const batch = (...calls: Array<[Hex, Hex]>): Hex => {
  const packed = calls.map(([to, data]) =>
    encodePacked(
      ['uint8', 'address', 'uint256', 'uint256', 'bytes'],
      [0, to, 0n, BigInt(size(data)), data]
    ).slice(2)
  );
  const data = encodeFunctionData({
    abi: ABI,
    functionName: 'multiSend',
    args: [`0x${packed.join('')}`],
  });
  return exec(data, MULTI_SEND, 1);
};

function report(data: Hex, options?: ReportOptions): JsonReport {
  const result = generateJsonReport(data, options);
  if (!result) throw new Error('not decoded');
  assertValidReport(result);
  renderHtmlReport(result);
  return result;
}

describe('decodeSafeChange', () => {
  it('uses the selectors of the deployed contracts', () => {
    expect([...SAFE_CHANGE_SELECTORS].sort()).toEqual([
      '0x0d582f13', // addOwnerWithThreshold
      '0x610b5925', // enableModule
      '0x694e80c3', // changeThreshold
      '0xe009cfde', // disableModule
      '0xe068df37', // setModuleGuard
      '0xe19a9dd9', // setGuard
      '0xe318b52b', // swapOwner
      '0xf08a0323', // setFallbackHandler
      '0xf8dc5dd9', // removeOwner
    ]);
  });

  it('takes the owner, not the list entry before it', () => {
    expect(decodeSafeChange(removeOwner(ALICE, 2n))).toEqual({
      action: 'remove_owner',
      signature: 'removeOwner(address,address,uint256)',
      added: null,
      removed: ALICE,
      threshold: 2n,
    });
    expect(decodeSafeChange(swapOwner(ALICE, BOB))).toMatchObject({
      added: BOB,
      removed: ALICE,
      threshold: null,
    });
    expect(decodeSafeChange(disableModule(ALICE))).toMatchObject({
      added: null,
      removed: ALICE,
    });
  });

  it('leaves other calls alone and throws on cut-off arguments', () => {
    expect(decodeSafeChange(transfer)).toBeNull();
    expect(decodeSafeChange('0x')).toBeNull();
    expect(() => decodeSafeChange(enableModule(ALICE).slice(0, 40))).toThrow();
  });
});

describe('risks of changing a Safe', () => {
  it.each<[string, Hex, string[], JsonReport['severity']]>([
    ['adds an owner', addOwner(ALICE, 2n), ['safe_signers_changed'], 'warn'],
    ['removes an owner', removeOwner(ALICE, 2n), ['safe_signers_changed'], 'warn'],
    ['replaces an owner', swapOwner(ALICE, BOB), ['safe_signers_changed'], 'warn'],
    ['sets a threshold', changeThreshold(3n), ['safe_signers_changed'], 'warn'],
    ['sets a threshold of one', changeThreshold(1n), ['safe_signers_changed', 'safe_single_signature'], 'high'],
    ['drops to one signer on the way', removeOwner(ALICE, 1n), ['safe_signers_changed', 'safe_single_signature'], 'high'],
    ['enables a module', enableModule(ALICE), ['safe_module_enabled'], 'high'],
    ['disables a module', disableModule(ALICE), [], 'info'],
    ['sets a guard', setGuard(ALICE), ['safe_guard_changed'], 'warn'],
    ['removes the guard', setGuard(ZERO), ['safe_guard_changed'], 'warn'],
    ['sets a module guard', setModuleGuard(ALICE), ['safe_guard_changed'], 'warn'],
    ['sets a fallback handler', setFallbackHandler(ALICE), ['safe_fallback_handler'], 'high'],
    ['removes the fallback handler', setFallbackHandler(ZERO), [], 'info'],
  ])('%s', (_name, data, risks, severity) => {
    const r = report(exec(data), { to: SAFE });
    expect(r.type).toBe('safe_exec');
    expect(r.risks).toEqual(risks);
    expect(r.severity).toBe(severity);
    expect(r.unchecked).toEqual([]);
    if (r.type !== 'safe_exec') return;
    expect(r.payload.innerReport).toMatchObject({
      type: 'safe_change',
      payload: { safe: SAFE },
    });
  });

  it('finds the change behind a harmless transfer in a batch', () => {
    const r = report(batch([ALICE, transfer], [SAFE, enableModule(BOB)]), { to: SAFE });
    expect(r.risks).toEqual(['safe_module_enabled']);
    expect(formatReportFooter(r)).toContain(
      `  Call [1] target=${SAFE}: safe_change (enable module ${BOB}) [high: safe_module_enabled]`
    );
  });

  it('is quiet about a module, guard, or handler on the allow list', () => {
    const lists = parseAddressLists({ allow: [ALICE] });
    for (const data of [enableModule(ALICE), setGuard(ALICE), setFallbackHandler(ALICE)]) {
      expect(report(exec(data), { lists }).risks).toEqual([]);
    }
    // Who signs, and how many, is worth a look even for a known address.
    expect(report(exec(addOwner(ALICE, 1n)), { lists }).risks).toEqual([
      'safe_signers_changed',
      'safe_single_signature',
    ]);
    // Removing the guard puts nobody on the list in charge of anything.
    expect(report(exec(setGuard(ZERO)), { lists }).risks).toEqual(['safe_guard_changed']);
  });

  it('checks the address that gains a role, not the one that loses it', () => {
    const joins = report(exec(swapOwner(ALICE, DRAINER)));
    expect(joins.risks).toEqual(['safe_signers_changed', 'phishing_spender']);
    expect(joins.listedAddresses.map((item) => item.path)).toEqual(['innerReport.added']);
    expect(report(exec(swapOwner(DRAINER, ALICE))).risks).toEqual(['safe_signers_changed']);
    expect(report(exec(disableModule(DRAINER))).risks).toEqual([]);
  });

  it('does not read cut-off arguments as a change', () => {
    const r = report(exec(enableModule(ALICE).slice(0, 40) as Hex));
    expect(r.risks).toEqual(['unchecked_call']);
  });
});

describe('a change that is only signed so far', () => {
  const fields =
    'address to,uint256 value,bytes data,uint8 operation,uint256 safeTxGas,uint256 baseGas,uint256 gasPrice,address gasToken,address refundReceiver,uint256 nonce';

  it('reads it from the SafeTx message', () => {
    const r = generateJsonReportFromAny(
      JSON.stringify({
        types: {
          SafeTx: fields.split(',').map((field) => {
            const [type, name] = field.split(' ');
            return { type, name };
          }),
        },
        primaryType: 'SafeTx',
        domain: { chainId: 1, verifyingContract: SAFE },
        message: {
          to: SAFE,
          value: '0',
          data: enableModule(DRAINER),
          operation: 0,
          safeTxGas: '0',
          baseGas: '0',
          gasPrice: '0',
          gasToken: ZERO,
          refundReceiver: ZERO,
          nonce: '4',
        },
      })
    )!;
    assertValidReport(r);
    expect(r.type).toBe('typed_data');
    expect(r.risks).toEqual(['safe_module_enabled', 'phishing_spender']);
  });
});

describe('showing a change', () => {
  it('says it in words', () => {
    const words = (data: Hex) => describeSafeChange(decodeSafeChange(data)!);
    expect(words(addOwner(ALICE, 1n))).toBe(`add owner ${ALICE}, 1 signature needed`);
    expect(words(removeOwner(ALICE, 2n))).toBe(`remove owner ${ALICE}, 2 signatures needed`);
    expect(words(swapOwner(ALICE, BOB))).toBe(`replace owner ${ALICE} with ${BOB}`);
    expect(words(changeThreshold(3n))).toBe('change threshold: 3 signatures needed');
    expect(words(setGuard(ZERO))).toBe('set guard to none');
    expect(words(setFallbackHandler(BOB))).toBe(`set fallback handler ${BOB}`);
  });

  it('prints the bare call too', () => {
    const bare = report(addOwner(ALICE, 1n), { to: SAFE });
    const text = formatPlainTextReport(bare).join('\n');
    expect(text).toContain('Detected: Safe addOwnerWithThreshold(address,uint256)');
    expect(text).toContain(`Change: add owner ${ALICE}, 1 signature needed`);
    expect(text).toContain(`Safe: ${SAFE}`);
    expect(renderHtmlReport(bare)).toContain('1 signature needed');
  });

  it('shows up when two versions of a transaction are compared', () => {
    const diff = diffReports(
      report(exec(addOwner(ALICE, 2n))),
      report(exec(addOwner(BOB, 1n)))
    );
    expect(diff.addedRisks).toEqual(['safe_single_signature']);
    expect(diff.addedAddresses).toEqual([{ address: BOB, role: 'safe_role' }]);
    expect(diff.amountChanges).toEqual([
      { field: 'inner.threshold', before: '2', after: '1' },
    ]);
  });
});
