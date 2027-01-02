import { describe, it, expect } from 'vitest';
import {
  APPROVAL_TO_EOA_RISK,
  BLOCKLISTED_SPENDER_RISK,
  BURN_TO_ZERO_ADDRESS_RISK,
  ERC1155_APPROVE_ALL_RISK,
  ERC721_APPROVE_ALL_RISK,
  KNOWN_RISK_IDS,
  RISK_SEVERITY_RANK,
  listKnownRisks,
  UNLIMITED_PERMIT_RISK,
  PERMIT2_NO_EXPIRY_RISK,
  MULTICALL_BATCHED_GRANT_RISK,
  MULTICALL_DEPTH_LIMIT_RISK,
  ERC4337_PAYMASTER_RISK,
  ERC4337_CALLDATA_APPROVAL_RISK,
  SAFE_DELEGATECALL_RISK,
  SAFE_HIDDEN_GRANT_RISK,
  SAFE_GAS_REFUND_RISK,
  SAFE_SIGNERS_CHANGED_RISK,
  SAFE_SINGLE_SIGNATURE_RISK,
  SAFE_MODULE_ENABLED_RISK,
  SAFE_GUARD_CHANGED_RISK,
  SAFE_FALLBACK_HANDLER_RISK,
  SAFE_MISSING_SIGNATURES_RISK,
  UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK,
  COWSWAP_HIDDEN_GRANT_RISK,
  ONEINCH_HIDDEN_GRANT_RISK,
  ZEROEX_HIDDEN_GRANT_RISK,
  SEAPORT_HIDDEN_GRANT_RISK,
  LOOKSRARE_HIDDEN_GRANT_RISK,
  BLUR_HIDDEN_GRANT_RISK,
  SUDOSWAP_ZERO_MIN_OUTPUT_RISK,
  UNISWAP_V2_ZERO_MIN_OUTPUT_RISK,
  UNISWAP_V3_ZERO_MIN_OUTPUT_RISK,
  EIP7702_DELEGATION_RISK,
  EIP7702_BROAD_DELEGATE_RISK,
  NATIVE_VALUE_NONPAYABLE_CALL_RISK,
  LIVE_CALL_REVERTED_RISK,
  PHISHING_SPENDER_RISK,
  RISK_REASONS,
  RISK_SEVERITIES,
  SOLANA_ATA_MISMATCH_RISK,
  SOLANA_SUSPICIOUS_CPI_RISK,
  SOLANA_AUTHORITY_CHANGE_RISK,
  SOLANA_TOKEN_DELEGATE_RISK,
  SOLANA_CLOSE_TO_OTHER_RISK,
  SOLANA_ACCOUNT_ASSIGN_RISK,
  SOLANA_DURABLE_NONCE_RISK,
  SEAPORT_UNPAID_ORDER_RISK,
  TYPED_DATA_ANY_CHAIN_RISK,
  TYPED_DATA_UNSIGNED_FIELDS_RISK,
  UNCHECKED_SIGNATURE_RISK,
  UNCHECKED_CALL_RISK,
  UNLIMITED_APPROVAL_RISK,
  describeRisks,
  highestSeverity,
  isKnownRiskId,
  reasonForRisk,
  severityForRisk,
} from '../src';

describe('risk reason catalog', () => {
  it('lists every currently emitted risk id exactly once', () => {
    expect([...KNOWN_RISK_IDS].sort()).toEqual(
      [
        UNLIMITED_APPROVAL_RISK,
        BURN_TO_ZERO_ADDRESS_RISK,
        ERC721_APPROVE_ALL_RISK,
        ERC1155_APPROVE_ALL_RISK,
        PHISHING_SPENDER_RISK,
        APPROVAL_TO_EOA_RISK,
        BLOCKLISTED_SPENDER_RISK,
        SOLANA_ATA_MISMATCH_RISK,
        SOLANA_SUSPICIOUS_CPI_RISK,
        SOLANA_AUTHORITY_CHANGE_RISK,
        SOLANA_TOKEN_DELEGATE_RISK,
        SOLANA_CLOSE_TO_OTHER_RISK,
        SOLANA_ACCOUNT_ASSIGN_RISK,
        SOLANA_DURABLE_NONCE_RISK,
        UNLIMITED_PERMIT_RISK,
        PERMIT2_NO_EXPIRY_RISK,
        MULTICALL_BATCHED_GRANT_RISK,
        MULTICALL_DEPTH_LIMIT_RISK,
        ERC4337_PAYMASTER_RISK,
        ERC4337_CALLDATA_APPROVAL_RISK,
        SAFE_DELEGATECALL_RISK,
        SAFE_HIDDEN_GRANT_RISK,
        SAFE_MISSING_SIGNATURES_RISK,
        SAFE_GAS_REFUND_RISK,
        SAFE_SIGNERS_CHANGED_RISK,
        SAFE_SINGLE_SIGNATURE_RISK,
        SAFE_MODULE_ENABLED_RISK,
        SAFE_GUARD_CHANGED_RISK,
        SAFE_FALLBACK_HANDLER_RISK,
        UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK,
        COWSWAP_HIDDEN_GRANT_RISK,
        ONEINCH_HIDDEN_GRANT_RISK,
        ZEROEX_HIDDEN_GRANT_RISK,
        SEAPORT_HIDDEN_GRANT_RISK,
        LOOKSRARE_HIDDEN_GRANT_RISK,
        BLUR_HIDDEN_GRANT_RISK,
        SUDOSWAP_ZERO_MIN_OUTPUT_RISK,
        UNISWAP_V2_ZERO_MIN_OUTPUT_RISK,
        UNISWAP_V3_ZERO_MIN_OUTPUT_RISK,
        EIP7702_DELEGATION_RISK,
        EIP7702_BROAD_DELEGATE_RISK,
        NATIVE_VALUE_NONPAYABLE_CALL_RISK,
        LIVE_CALL_REVERTED_RISK,
        UNCHECKED_CALL_RISK,
        SEAPORT_UNPAID_ORDER_RISK,
        TYPED_DATA_ANY_CHAIN_RISK,
        TYPED_DATA_UNSIGNED_FIELDS_RISK,
        UNCHECKED_SIGNATURE_RISK,
      ].sort()
    );
    expect(new Set(KNOWN_RISK_IDS).size).toBe(KNOWN_RISK_IDS.length);
  });

  it('has a non-empty unique reason for every known id', () => {
    const reasons = KNOWN_RISK_IDS.map((id) => RISK_REASONS[id]);
    for (const reason of reasons) {
      expect(reason.length).toBeGreaterThan(20);
      expect(reason).toMatch(/[.]$/);
    }
    expect(new Set(reasons).size).toBe(reasons.length);
    expect(Object.keys(RISK_REASONS).sort()).toEqual([...KNOWN_RISK_IDS].sort());
  });

  it('looks up known ids and falls back for unknown ones', () => {
    expect(isKnownRiskId(UNLIMITED_APPROVAL_RISK)).toBe(true);
    expect(isKnownRiskId('not_a_real_risk')).toBe(false);
    expect(reasonForRisk(UNLIMITED_APPROVAL_RISK)).toBe(
      RISK_REASONS[UNLIMITED_APPROVAL_RISK]
    );
    expect(reasonForRisk('not_a_real_risk')).toBe(
      'No reason is recorded for risk id not_a_real_risk.'
    );
  });

  it('pairs ids with reasons in the given order, including duplicates', () => {
    const ids = [
      PHISHING_SPENDER_RISK,
      APPROVAL_TO_EOA_RISK,
      PHISHING_SPENDER_RISK,
    ];
    expect(describeRisks(ids)).toEqual([
      {
        id: PHISHING_SPENDER_RISK,
        reason: RISK_REASONS[PHISHING_SPENDER_RISK],
        severity: 'high',
      },
      {
        id: APPROVAL_TO_EOA_RISK,
        reason: RISK_REASONS[APPROVAL_TO_EOA_RISK],
        severity: 'warn',
      },
      {
        id: PHISHING_SPENDER_RISK,
        reason: RISK_REASONS[PHISHING_SPENDER_RISK],
        severity: 'high',
      },
    ]);
    expect(describeRisks([])).toEqual([]);
  });
});

describe('risk severity catalog', () => {
  it('assigns a valid severity to every known id', () => {
    expect(Object.keys(RISK_SEVERITIES).sort()).toEqual(
      [...KNOWN_RISK_IDS].sort()
    );
    for (const id of KNOWN_RISK_IDS) {
      expect(['info', 'warn', 'high']).toContain(RISK_SEVERITIES[id]);
    }
  });

  it('marks drain-capable and untrusted-party grants as high', () => {
    expect(severityForRisk(UNLIMITED_APPROVAL_RISK)).toBe('high');
    expect(severityForRisk(ERC721_APPROVE_ALL_RISK)).toBe('high');
    expect(severityForRisk(ERC1155_APPROVE_ALL_RISK)).toBe('high');
    expect(severityForRisk(PHISHING_SPENDER_RISK)).toBe('high');
    expect(severityForRisk(BLOCKLISTED_SPENDER_RISK)).toBe('high');
    expect(severityForRisk(SOLANA_SUSPICIOUS_CPI_RISK)).toBe('high');
    expect(severityForRisk(SOLANA_AUTHORITY_CHANGE_RISK)).toBe('high');
    expect(severityForRisk(SAFE_DELEGATECALL_RISK)).toBe('high');
  });

  it('marks heuristic EOA grants and burns as warn', () => {
    expect(severityForRisk(APPROVAL_TO_EOA_RISK)).toBe('warn');
    expect(severityForRisk(BURN_TO_ZERO_ADDRESS_RISK)).toBe('warn');
    expect(severityForRisk(SAFE_HIDDEN_GRANT_RISK)).toBe('warn');
    expect(severityForRisk(SAFE_MISSING_SIGNATURES_RISK)).toBe('warn');
    expect(severityForRisk(UNIVERSAL_ROUTER_HIDDEN_GRANT_RISK)).toBe('warn');
    expect(severityForRisk(ONEINCH_HIDDEN_GRANT_RISK)).toBe('warn');
    expect(severityForRisk(ZEROEX_HIDDEN_GRANT_RISK)).toBe('warn');
    expect(severityForRisk(SEAPORT_HIDDEN_GRANT_RISK)).toBe('warn');
    expect(severityForRisk(LOOKSRARE_HIDDEN_GRANT_RISK)).toBe('warn');
    expect(severityForRisk(UNISWAP_V2_ZERO_MIN_OUTPUT_RISK)).toBe('warn');
    expect(severityForRisk(UNISWAP_V3_ZERO_MIN_OUTPUT_RISK)).toBe('warn');
  });

  it('defaults unknown ids to warn so they are not dropped as info', () => {
    expect(severityForRisk('not_a_real_risk')).toBe('warn');
  });

  it('rolls up the highest severity, treating an empty list as info', () => {
    expect(highestSeverity([])).toBe('info');
    expect(highestSeverity([APPROVAL_TO_EOA_RISK])).toBe('warn');
    expect(
      highestSeverity([APPROVAL_TO_EOA_RISK, PHISHING_SPENDER_RISK])
    ).toBe('high');
    expect(
      highestSeverity([BURN_TO_ZERO_ADDRESS_RISK, APPROVAL_TO_EOA_RISK])
    ).toBe('warn');
  });

  it('lists every known risk once, most severe first and then by id', () => {
    const list = listKnownRisks();
    expect(list.map((r) => r.id).sort()).toEqual([...KNOWN_RISK_IDS].sort());
    expect(list[0]!.severity).toBe('high');
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1]!;
      const cur = list[i]!;
      const rank = RISK_SEVERITY_RANK;
      expect(rank[prev.severity]).toBeGreaterThanOrEqual(rank[cur.severity]);
      if (prev.severity === cur.severity) {
        expect(prev.id.localeCompare(cur.id)).toBeLessThan(0);
      }
    }
  });

  it('gives each listed risk the reason and severity it reports elsewhere', () => {
    for (const risk of listKnownRisks()) {
      expect(risk.reason).toBe(reasonForRisk(risk.id));
      expect(risk.severity).toBe(severityForRisk(risk.id));
    }
  });
});
