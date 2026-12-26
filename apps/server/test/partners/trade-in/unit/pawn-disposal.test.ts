import { describe, expect, it } from 'vitest';
import {
  disposalAmounts,
  type IDisposalEntry,
  type ISaleOrder,
  saleProceeds,
} from '#modules/partners/trade-in/domain/pawns/pawn-disposal.policy.js';
import { DAY_MS, type IPawnPolicy } from '#modules/partners/trade-in/domain/pawns/pawn-interest.policy.js';

const START = new Date('2026-11-01T00:00:00Z');
const day = (days: number) => new Date(START.getTime() + days * DAY_MS);
const policy: IPawnPolicy = {
  calculation: 'compound_0_3_v2',
  dailyRateBasisPoints: 30,
  dayCount: 'completed_days',
  rounding: 'nearest',
  graceDays: 2,
  interestStopEvent: 'verified_repayment',
};
const loan = { principalVnd: 1_000_000, policy, disbursedAt: START, settledAt: null, payments: [] };
const sale: IDisposalEntry = {
  id: 1,
  kind: 'sale',
  amountVnd: 1_100_000,
  costsVnd: 50_000,
  orderItemId: 5,
  externalReference: null,
  statement: null,
  createdAt: day(10),
};

describe('the money of a sale', () => {
  it('pays the costs, the principal, then the interest; the rest is the customer’s', () => {
    // 1,000,000 × 1.003^10 = 1,030,408.
    expect(disposalAmounts(loan, [sale], day(20))).toEqual({
      proceedsVnd: 1_100_000,
      costsVnd: 50_000,
      repaymentsVnd: 0,
      surplusPaidVnd: 0,
      principalAppliedVnd: 1_000_000,
      interestAppliedVnd: 30_408,
      interestVnd: 30_408,
      remainingVnd: 0,
      surplusVnd: 19_592,
    });
  });

  it('that was taken back opens the debt again', () => {
    const revision: IDisposalEntry = { ...sale, id: 2, kind: 'sale_revision', amountVnd: -100_000, costsVnd: 0 };
    const amounts = disposalAmounts(loan, [sale, revision], day(10));
    expect(amounts).toMatchObject({ proceedsVnd: 1_000_000, remainingVnd: 80_408, surplusVnd: 0 });
  });
});

const payment = { id: 7, amountVnd: 2_000_000, externalReference: 'BANK-1', createdAt: day(12) };
const order: ISaleOrder = {
  id: 3,
  status: 'DELIVERED',
  paymentStatus: 'PAID',
  subtotalVnd: 2_000_000,
  discountVnd: 0,
  totalVnd: 2_000_000,
  prepaidVnd: 0,
  lines: [
    { id: 5, productId: 50, quantity: 1, unitPriceVnd: 1_500_000 },
    { id: 6, productId: 60, quantity: 1, unitPriceVnd: 500_000 },
  ],
  receipt: payment,
  prepayment: null,
  hasOpenReturn: false,
  refunds: [],
};
const proceeds = (changes: Partial<ISaleOrder> = {}, disposedAt = day(11)) =>
  saleProceeds({ ...order, ...changes }, 5, 50, disposedAt);

describe('the proceeds of a unit', () => {
  it('are its price without its share of the discount and what was refunded for it', () => {
    expect(proceeds().netProceedsVnd).toBe(1_500_000);
    const refunds = [
      {
        id: 1,
        merchandiseVnd: 150_000,
        lines: [
          { orderItemId: 5, merchandiseVnd: 100_000 },
          { orderItemId: 6, merchandiseVnd: 50_000 },
        ],
      },
    ];
    const discounted = { discountVnd: 200_000, totalVnd: 1_800_000, receipt: { ...payment, amountVnd: 1_800_000 } };
    expect(proceeds({ ...discounted, refunds })).toMatchObject({ netProceedsVnd: 1_250_000, refundIds: [1] });
  });

  it.each<[string, Partial<ISaleOrder>, string]>([
    ['not delivered', { status: 'SHIPPED' }, 'PAWN_SALE_UNCOLLECTED'],
    ['not paid in full', { receipt: { ...payment, amountVnd: 1_999_999 } }, 'PAWN_SALE_UNCOLLECTED'],
    ['paid without a record', { receipt: null }, 'PAWN_SALE_UNCOLLECTED'],
    ['claimed by the buyer', { hasOpenReturn: true }, 'PAWN_SALE_DISPUTED'],
    [
      'refunded without saying for what',
      { refunds: [{ id: 1, merchandiseVnd: 1000, lines: null }] },
      'PAWN_REFUND_ALLOCATION_REQUIRED',
    ],
  ])('are refused while the sale is %s', (_, changes, reason) => {
    expect(() => proceeds(changes)).toThrow(expect.objectContaining({ reason }));
  });

  it('are refused for a payment from before the disposal', () => {
    expect(() => proceeds({}, day(13))).toThrow('delivered and paid in full');
  });
});
