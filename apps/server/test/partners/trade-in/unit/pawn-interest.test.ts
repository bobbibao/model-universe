import { describe, expect, it } from 'vitest';
import {
  assertPrincipal,
  DAY_MS,
  estimatePawn,
  interestByDays,
  type IPawnFlow,
  type IPawnPolicy,
  owedAfterDaysVnd,
  parsePawnPolicy,
  pawnStatement,
  quoteExtension,
} from '#modules/partners/trade-in/domain/pawn-interest.policy.js';
import { omit } from '#common/domain/omit.js';

const START = new Date('2026-10-01T00:00:00Z');
const day = (days: number) => new Date(START.getTime() + days * DAY_MS);

const policy: IPawnPolicy = {
  calculation: 'compound_0_3_v2',
  cashFlowClock: 'elapsed_24h_periods',
  legalMode: 'approved',
  legalApprovedBy: 9,
  legalReference: 'QD-1',
  dailyRateBasisPoints: 30,
  dayCount: 'completed_days',
  rounding: 'nearest',
  graceDays: 2,
  interestStopEvent: 'verified_repayment',
};

describe('the interest of a loan', () => {
  it.each([
    [1, 1_003_000],
    [2, 1_006_009],
    [30, 1_094_027],
    [232, 2_000_000],
    [400, 2_000_000],
  ])('makes 1,000,000 VND after %i days %i', (days, owedVnd) => {
    expect(owedAfterDaysVnd(1_000_000, days)).toBe(owedVnd);
  });

  it.each([
    ['ceil', 4_075],
    ['floor', 4_074],
    ['nearest', 4_074],
  ] as const)('of an old contract, by started days and rounded %s, is %i', (rounding, interestVnd) => {
    const old: IPawnPolicy = {
      ...{ dailyRateBasisPoints: 3, dayCount: 'started_days', rounding, graceDays: 2 },
      interestStopEvent: 'asset_handback',
    };
    expect(interestByDays(1_234_567, old, START, day(10.5))).toEqual({ days: 11, interestVnd, capped: false });
  });

  const nothing = { principalVnd: 0, interestVnd: 0, creditAppliedVnd: 0 };
  const paidBack: IPawnFlow = {
    ...{ kind: 'redemption', amountVnd: 530_000, principalVnd: 500_000, interestVnd: 30_000, creditAppliedVnd: 0 },
    createdAt: day(10),
  };
  const prepaid: IPawnFlow = { ...nothing, kind: 'extension_credit', amountVnd: 20_000, createdAt: day(12) };
  const sold: IPawnFlow = {
    ...{ ...nothing, kind: 'disposal_receipt', amountVnd: 300_000, sourceKey: 'sale:1', createdAt: day(35) },
  };

  it('goes on from what is left after a payment, and takes a prepayment off', () => {
    expect(pawnStatement(1_000_000, policy, START, day(20), [paidBack, prepaid])).toMatchObject({
      principalOutstandingVnd: 500_000,
      interestOutstandingVnd: 15_625,
      creditAppliedVnd: 15_625,
      surplusCreditVnd: 4_375,
      remainingVnd: 500_000,
    });
  });

  it('is paid before the loan when the unit was sold', () => {
    expect(pawnStatement(1_000_000, policy, START, day(40), [paidBack, prepaid, sold])).toMatchObject({
      disposalInterestAppliedVnd: 20_000,
      disposalPrincipalAppliedVnd: 300_000,
      principalOutstandingVnd: 200_000,
      interestOutstandingVnd: 22_631,
      remainingVnd: 222_631,
    });
  });

  it.each<[number, number, readonly IPawnFlow[], object]>([
    [2_000_000, 60, [], { creditDueVnd: 102_868, projectedDebtVnd: 1_196_895, eligible: true }],
    [1_250_000, 90, [paidBack, prepaid], { creditDueVnd: 104_611, projectedDebtVnd: 635_915, eligible: true }],
    [1_250_000, 90, [], { creditDueVnd: 215_408, projectedDebtVnd: 1_309_435, eligible: false }],
  ])('of an appraisal of %i until day %i decides about another due date', (appraisalVnd, until, flows, expected) => {
    const dates = { disbursedAt: START, dueAt: day(30), proposedDueAt: day(until) };
    expect(quoteExtension({ principalVnd: 1_000_000, appraisalVnd, policy }, dates, flows)).toMatchObject(expected);
  });

  it('reduces the principal at the hour of a payment, not for the whole day', () => {
    const { interestOutstandingVnd } = pawnStatement(1_000_000, policy, START, day(0.5), []);
    const paid: IPawnFlow = {
      kind: 'redemption',
      amountVnd: 500_000 + interestOutstandingVnd,
      principalVnd: 500_000,
      interestVnd: interestOutstandingVnd,
      creditAppliedVnd: 0,
      createdAt: day(0.5),
    };
    expect(pawnStatement(1_000_000, policy, START, day(1), [paid])).toMatchObject({
      principalOutstandingVnd: 500_000,
      interestOutstandingVnd: 749,
    });
  });
});

describe('what the shop lends', () => {
  it('is half of the selling price', () => {
    expect(estimatePawn(500_001, true).amountVnd).toBe(250_001);
  });

  it.each([500_000, 800_000])('may be %i of an appraisal of 1,000,000', (principal) => {
    expect(() => {
      assertPrincipal(1_000_000, principal);
    }).not.toThrow();
  });

  it.each([499_999, 800_001])('may not be %i of an appraisal of 1,000,000', (principal) => {
    expect(() => {
      assertPrincipal(1_000_000, principal);
    }).toThrow('between 50% and 80%');
  });

  it('needs the approved compound rule', () => {
    expect(parsePawnPolicy({ ...policy })).toEqual(policy);
    for (const settings of [undefined, {}, omit(policy, 'calculation'), { ...policy, dailyRateBasisPoints: 10 }])
      expect(() => parsePawnPolicy(settings)).toThrow('approve the pawn policy');
  });
});
