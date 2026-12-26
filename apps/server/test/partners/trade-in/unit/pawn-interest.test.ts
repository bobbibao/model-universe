import * as fc from 'fast-check';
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
  type PawnFlowKind,
  pawnStatement,
  quoteExtension,
} from '#modules/partners/trade-in/domain/pawns/pawn-interest.policy.js';
import { omit } from '#common/domain/omit.js';
import { pawnRules } from '#test/partners/trade-in/todays-shop.js';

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

const principalVnd = fc.oneof(fc.integer({ min: 1, max: 5_000_000 }), fc.integer({ min: 1, max: 2_147_483_647 }));
const moment = fc.integer({ min: 0, max: 300 * DAY_MS }).map((elapsed) => new Date(START.getTime() + elapsed));
const flow = fc.record({
  kind: fc.constantFrom<PawnFlowKind>(
    'redemption',
    'extension_credit',
    'credit_refund',
    'disposal_receipt',
    'disposal_reversal',
    'disposal_surplus',
  ),
  amountVnd: fc.integer({ min: 0, max: 3_000_000 }),
  principalVnd: fc.integer({ min: 0, max: 1_000_000 }),
  interestVnd: fc.integer({ min: 0, max: 100_000 }),
  creditAppliedVnd: fc.integer({ min: 0, max: 50_000 }),
  sourceKey: fc.constantFrom('sale:1', 'sale:2', 'repayment:3'),
  createdAt: moment,
});
const flows = fc.array(flow, { maxLength: 8 });
const rate = fc.constantFrom(0, 30);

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

  it('is the interest of today for every principal, rule and day', async () => {
    await fc.assert(
      fc.property(
        principalVnd,
        moment,
        fc.record({
          calculation: fc.constantFrom('compound_0_3_v2', undefined),
          dailyRateBasisPoints: fc.constantFrom(0, 3, 30),
          dayCount: fc.constantFrom('started_days', 'completed_days'),
          rounding: fc.constantFrom('ceil', 'floor', 'nearest'),
        }),
        (principal, at, { calculation, ...rules }) => {
          const signed: IPawnPolicy = {
            ...rules,
            ...(calculation && { calculation }),
            graceDays: 2,
            interestStopEvent: 'asset_handback',
          };
          expect(interestByDays(principal, signed, START, at)).toEqual(
            pawnRules.pawnInterest(principal, signed, START, at),
          );
        },
      ),
      { numRuns: 300 },
    );
  });

  it('owes the same as today after any payments, prepayments and sales', async () => {
    await fc.assert(
      fc.property(principalVnd, rate, moment, flows, fc.option(moment), (principal, basisPoints, at, moved, stop) => {
        const signed = { ...policy, dailyRateBasisPoints: basisPoints };
        const today = pawnRules.pawnCashFlowEstimate(principal, signed, START, at, moved, stop ?? undefined);
        expect(pawnStatement(principal, signed, START, at, moved, stop)).toEqual(today);
      }),
      { numRuns: 300 },
    );
  });

  it('asks the same prepayment as today for another due date', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 50_000_000 }),
        fc.integer({ min: 1, max: 100_000_000 }),
        fc.integer({ min: 1, max: 100 }),
        fc.integer({ min: 1, max: 365 }),
        flows,
        (principal, appraisalVnd, dueIn, addedDays, moved) => {
          const dates = { disbursedAt: START, dueAt: day(dueIn), proposedDueAt: day(dueIn + addedDays) };
          const { dueAt, proposedDueAt } = dates;
          expect(quoteExtension({ principalVnd: principal, appraisalVnd, policy }, dates, moved)).toEqual(
            pawnRules.pawnExtensionQuote(principal, appraisalVnd, policy, START, dueAt, proposedDueAt, moved),
          );
        },
      ),
      { numRuns: 100 },
    );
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
  it('is half of the selling price, as today', async () => {
    await fc.assert(
      fc.property(fc.option(fc.integer({ min: 0, max: 1_000_000_000 })), fc.boolean(), (priceVnd, isApproved) => {
        expect(estimatePawn(priceVnd, isApproved)).toEqual(pawnRules.estimatePawn(priceVnd, { approved: isApproved }));
      }),
    );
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
