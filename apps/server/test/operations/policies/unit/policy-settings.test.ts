import { DEFAULT_VOUCHER_POLICY } from '@mu/domain';
import { describe, expect, it } from 'vitest';
import {
  approvedSettings,
  POLICY_NAMES,
  type PolicyName,
  type PolicySettings,
} from '#modules/operations/policies/policies/policy-settings.policy.js';

const PAWN = {
  dailyRateBasisPoints: 0,
  cashFlowClock: 'elapsed_24h_periods',
  dayCount: 'completed_days',
  rounding: 'nearest',
  calculation: 'compound_0_3_v2',
  graceDays: 2,
  interestStopEvent: 'verified_repayment',
  legalMode: 'simulation',
};
const LEGAL = { legalMode: 'approved', legalReference: 'Contract 12/2026' };
const VALID: Readonly<Record<PolicyName, PolicySettings>> = {
  'stock-cost': { method: 'FIFO' },
  reservation: {
    priceBasis: 'net_merchandise',
    dayCutoff: 'elapsed_24h',
    extensionMode: 'original_start_tiers',
    ruleVersion: 'hold-deposit-2026-10-28',
  },
  loyalty: {
    rewardTable: 'source_shared_v1',
    stacking: 'v6.2',
    refundRounding: 'cumulative_net',
    lifetimeRefund: 'reverse_earned',
    voucherExpiryDays: 1,
    returnControlDays: 30,
  },
  marketplace: {
    commissionBasisPoints: 2000,
    guaranteeBasisPoints: 1000,
    guaranteeRounding: 'ceil',
    settlementDelayDays: 0,
    shippingAllocation: 'per_seller_quote',
  },
  buyback: { inboundCod: 'not_supported' },
  pawn: PAWN,
  voucher: { ...DEFAULT_VOUCHER_POLICY },
};
const approve = (name: PolicyName, changes: PolicySettings = {}) =>
  approvedSettings(name, { ...VALID[name], ...changes }, 7);

it.each(POLICY_NAMES)('keeps every setting of %s, the unknown ones too', (name) => {
  expect(approve(name, { note: 'kept' })).toEqual({ ...VALID[name], note: 'kept' });
});

it.each(['reservation', 'loyalty', 'marketplace', 'buyback', 'pawn'] as const)(
  'refuses %s when any of its rules is left out or unknown',
  (name) => {
    for (const field of Object.keys(VALID[name]))
      for (const value of [undefined, null, 'other', -1])
        expect(() => approve(name, { [field]: value }), `${field}: ${value}`).toThrow(field);
  },
);

it.each<[PolicyName, PolicySettings]>([
  ['loyalty', { voucherExpiryDays: 0 }],
  ['loyalty', { returnControlDays: 31 }],
  ['loyalty', { returnControlDays: 1.5 }],
  ['marketplace', { commissionBasisPoints: 2001 }],
  ['marketplace', { guaranteeBasisPoints: 999 }],
  ['voucher', { keepPlainBps: 7999 }],
  ['voucher', { minimumProfitVnd: 49_999 }],
  ['pawn', { dailyRateBasisPoints: 3 }],
  ['pawn', { graceDays: 3 }],
])('refuses %s with %o', (name, changes) => {
  expect(() => approve(name, changes)).toThrow(expect.objectContaining({ reason: 'POLICY_SETTINGS_INVALID' }) as Error);
});

describe('the legal approval of pawns', () => {
  it('names the person who approved it, whatever the request says', () => {
    expect(approve('pawn', { ...LEGAL, legalApprovedBy: 1 })).toEqual({ ...PAWN, ...LEGAL, legalApprovedBy: 7 });
    expect(approve('pawn', { legalReference: 'Contract 12/2026', legalApprovedBy: 1 })).toEqual(PAWN);
  });

  it('needs its reference and the rate that belongs to its kind', () => {
    for (const legalReference of [undefined, 'short', '       x       ', 'x'.repeat(1001)])
      expect(() => approve('pawn', { ...LEGAL, legalReference })).toThrow('legalReference');
    const free = { ...LEGAL, approvalType: 'owner_operational' };
    const paid = { ...LEGAL, approvalType: 'owner_rate_0_3', dailyRateBasisPoints: 30 };
    for (const terms of [free, paid]) {
      expect(approve('pawn', terms)).toMatchObject(terms);
      expect(() => approve('pawn', { ...terms, legalMode: 'simulation' })).toThrow('approvalType');
      const dailyRateBasisPoints = terms === free ? 30 : 0;
      expect(() => approve('pawn', { ...terms, dailyRateBasisPoints })).toThrow('approvalType');
    }
  });
});
