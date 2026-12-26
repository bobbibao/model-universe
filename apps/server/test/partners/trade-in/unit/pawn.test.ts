import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  estimatePawn,
  type IPawnPolicy,
} from '#modules/partners/trade-in/domain/pawns/pawn-interest.policy.js';
import {
  type IPawnPayment,
  type IPawnProps,
  type IPawnTerms,
  Pawn,
} from '#modules/partners/trade-in/domain/pawns/pawn.entity.js';

const START = new Date('2026-11-01T00:00:00Z');
const day = (days: number) => new Date(START.getTime() + days * DAY_MS);

const compound: IPawnPolicy = {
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
/** Contracts from before the compound rule: 0.03% a day, until the unit is handed back. */
const simple: IPawnPolicy = {
  legalMode: 'approved',
  legalApprovedBy: 9,
  legalReference: 'QD-0',
  dailyRateBasisPoints: 3,
  dayCount: 'completed_days',
  rounding: 'ceil',
  graceDays: 2,
  interestStopEvent: 'asset_handback',
};
const termsWith = (policy: IPawnPolicy): IPawnTerms => ({
  appraisalVnd: 2_000_000,
  principalVnd: 1_000_000,
  termDays: 30,
  contractText: 'Hợp đồng mẫu',
  disposalAfterGrace: true,
  policyVersion: 1,
  policy,
});

const submitted = Pawn.submit(
  1,
  {
    userId: 1,
    requestKey: 'key',
    requestDigest: 'digest',
    asset: {
      name: 'MG mẫu',
      modelCode: 'MG-1',
      version: 'Thường',
      assemblyState: 'assembled',
      boxCondition: 'Đủ',
      accessories: 'Đủ',
      defects: 'Không',
      repairHistory: 'Không',
    },
    conditionCase: null,
    conditionCaseStatus: 'resolved',
    referenceProductId: null,
    referenceCondition: 'new',
    webQuote: estimatePawn(2_000_000, true),
  },
  START,
);
const inState = (changes: Partial<IPawnProps>) =>
  Pawn.restore({
    ...submitted.props,
    status: 'active',
    terms: termsWith(compound),
    contractReference: 'HD-1',
    custodyAt: START,
    custodyReference: 'KHO-1',
    disbursedAt: START,
    dueAt: day(30),
    governance: { identityVerified: true, ownershipVerified: true },
    ...changes,
  });
const redemption = (changes: Partial<IPawnPayment>): IPawnPayment => ({
  kind: 'redemption',
  amountVnd: 0,
  principalVnd: 0,
  interestVnd: 0,
  creditAppliedVnd: 0,
  extensionRequestId: null,
  createdAt: day(10),
  ...changes,
});

describe('a repayment', () => {
  it('pays the interest first', () => {
    const pawn = inState({});
    // 1,000,000 × 1.003^10 = 1,030,408.
    expect(pawn.balance([], day(10))).toMatchObject({ interestVnd: 30_408, remainingVnd: 1_030_408 });
    const split = { principalVnd: 469_592, interestVnd: 30_408, creditAppliedVnd: 0 };
    expect(pawn.redeem(500_000, [], day(10))).toEqual(split);
    expect(pawn.props.status).toBe('active');
    const paid = redemption({ amountVnd: 500_000, ...split });
    expect(pawn.balance([paid], day(10)).remainingVnd).toBe(530_408);
    expect(pawn.redeem(530_408, [paid], day(10))).toEqual({
      principalVnd: 530_408,
      interestVnd: 0,
      creditAppliedVnd: 0,
    });
    expect(pawn.props).toMatchObject({ status: 'repaid', paidAt: day(10) });
  });

  it('may not be more than what is owed, and an old contract is settled in one payment', () => {
    expect(() => inState({}).redeem(1_030_409, [], day(10))).toThrow('more than what is still owed');
    const old = inState({ terms: termsWith(simple) });
    expect(old.balance([], day(10))).toMatchObject({ interestVnd: 3000, remainingVnd: 1_003_000 });
    expect(() => old.redeem(500_000, [], day(10))).toThrow('in one payment');
    expect(old.redeem(1_003_000, [], day(10))).toEqual({
      principalVnd: 1_000_000,
      interestVnd: 3000,
      creditAppliedVnd: 0,
    });
  });

  it('of an old contract stops the interest only when the unit goes back', () => {
    const paid = redemption({ amountVnd: 1_003_000, principalVnd: 1_000_000, interestVnd: 3000 });
    const old = inState({ terms: termsWith(simple), status: 'repaid', paidAt: day(10) });
    expect(old.balance([paid], day(12)).remainingVnd).toBe(600);
    expect(() => old.handBack('Trả hàng', old.balance([paid], day(12)), day(12))).toThrow('remaining interest first');
    const current = inState({ status: 'repaid', paidAt: day(10) });
    const settled = redemption({ amountVnd: 1_030_408, principalVnd: 1_000_000, interestVnd: 30_408 });
    expect(current.balance([settled], day(50)).remainingVnd).toBe(0);
  });
});

describe('the due date', () => {
  it.each([
    [29, 'active', null],
    [30, 'active', 'DUE_GRACE'],
    [32, 'active', 'OVERDUE_REVIEW'],
    [32, 'DUE_GRACE', 'OVERDUE_REVIEW'],
    [31, 'DUE_GRACE', null],
    [40, 'repaid', null],
  ] as const)('after %i days makes a contract that was %s %s', (days, status, next) => {
    expect(inState({ status }).followDueDate(day(days))).toBe(next);
  });
});

describe('real money', () => {
  it('never moves under a policy that is only a simulation, or while the unit is disputed', () => {
    const pretended = inState({
      status: 'in_custody',
      disbursedAt: null,
      terms: termsWith({ ...compound, legalMode: 'simulation' }),
    });
    expect(() => {
      pretended.disburse(1_000_000, START);
    }).toThrow('not approved for real money');
    const governance = { identityVerified: true, ownershipVerified: true, disputed: true };
    expect(() => inState({ governance }).redeem(100_000, [], day(10))).toThrow('resolve every dispute');
  });

  it('is prepaid only for the extension that waits', () => {
    expect(() => inState({}).prepayExtension(1000, [])).toThrow('has to ask for an extension');
  });
});
