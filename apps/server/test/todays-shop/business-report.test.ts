import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { periodOf } from '#common/domain/period.js';
import {
  type IReportedOrder,
  type IReportFacts,
  periodBefore,
  type PeriodSummary,
  seriesOf,
  summarize,
} from '#modules/operations/reporting/reports/business-report.js';
import { buildFinanceReport } from './rules.js';

/** The facts as the live shop's report reads them. */
const asToday = (facts: IReportFacts) => ({
  orders: facts.orders.map((order) => ({
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    subtotal: order.subtotalVnd,
    discount: order.discountVnd,
    shippingFee: order.shippingFeeVnd,
    shippingDiscountVnd: order.shippingDiscountVnd,
    tax: order.taxVnd,
    total: order.totalVnd,
    couponCode: order.couponCode,
    benefitSnapshot: {
      scope: order.isFundedByShop ? 'shop_owned' : 'partner_owned',
      voucher: { discountVnd: order.voucherVnd },
      rank: { discountVnd: order.rankVnd },
    },
    items: order.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      productName: line.productName,
      quantity: line.quantity,
      unitPrice: line.unitPriceVnd,
      modelSnapshot: { financeListUnitVnd: line.listPriceVnd, partnerId: line.partnerId },
    })),
    review: order.review && {
      costsReviewed: order.review.isComplete,
      items: [...order.review.unitCostsVnd].map(([orderItemId, unitCostVnd]) => ({ orderItemId, unitCostVnd })),
    },
  })),
  refunds: facts.refunds.map((refund) => ({ ...refund, createdAt: refund.createdAt.toISOString() })),
  cash: facts.cash.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
  restocks: facts.restocks.map(({ restockedAt, quantity, costVnd }) => ({
    createdAt: restockedAt.toISOString(),
    quantity,
    unitCostVnd: costVnd === null ? null : costVnd / quantity,
  })),
  expenses: facts.expenses.map(({ incurredAt, category, amountVnd }) => ({
    incurredAt: incurredAt.toISOString(),
    categorySnapshot: category,
    amountVnd,
  })),
});

/** Of these the live shop knows nothing. */
const NEW_CATEGORIES = ['MARKETING', 'TECHNOLOGY'];

/** Among equal products the live shop keeps the order of the database; the new report goes by id. */
const comparable = <T extends Pick<PeriodSummary, 'topProducts' | 'topProductsByRevenue' | 'expenseGroups'>>(
  summary: T,
) => {
  const sorted = (products: PeriodSummary['topProducts']) => products.toSorted((a, b) => a.productId - b.productId);
  return {
    ...summary,
    expenseGroups: summary.expenseGroups.filter(({ category }) => !NEW_CATEGORIES.includes(category)),
    topProducts: sorted(summary.topProducts),
    topProductsByRevenue: sorted(summary.topProductsByRevenue),
  };
};

const amount = fc.integer({ min: 0, max: 50_000_000 });
const at = fc
  .integer({ min: Date.parse('2026-08-01T00:00:00Z'), max: Date.parse('2026-12-31T00:00:00Z') })
  .map((time) => new Date(time));
const COUPONS = [null, 'MEMBER10', 'MEMBER-12', 'M2610-7', 'MEMBER-', 'TET2026', 'member-12'];

const randomLine = fc.record({
  productId: fc.integer({ min: 1, max: 6 }),
  quantity: fc.integer({ min: 1, max: 4 }),
  unitPriceVnd: amount,
  listPriceVnd: fc.option(amount),
  partnerId: fc.option(fc.integer({ min: 1, max: 3 }), { freq: 8 }),
  unitCostVnd: fc.option(amount, { freq: 6 }),
});
const randomOrder = fc
  .record({
    status: fc.constantFrom<IReportedOrder['status'][]>('DELIVERED', 'DELIVERED', 'PROCESSING', 'SHIPPED', 'CANCELLED'),
    createdAt: at,
    deliveredAt: fc.option(at, { freq: 8 }),
    lines: fc.array(randomLine, { minLength: 1, maxLength: 3 }),
    discountVnd: amount,
    shippingFeeVnd: amount,
    shippingDiscountVnd: amount,
    taxVnd: amount,
    addsUp: fc.boolean(),
    couponCode: fc.constantFrom(...COUPONS),
    voucherVnd: amount,
    rankVnd: amount,
    isFundedByShop: fc.boolean(),
    review: fc.constantFrom('none', 'open', 'complete'),
  })
  .map(({ lines, addsUp, review, ...order }) => ({ lines, addsUp, review, order }));

type RandomOrder = typeof randomOrder extends fc.Arbitrary<infer T> ? T : never;
const toOrder = ({ lines, addsUp, review, order }: RandomOrder, index: number): IReportedOrder => {
  const items = lines.map((line, position) => ({
    ...line,
    id: index * 10 + position,
    productName: `P${line.productId}`,
    // It has no lots: there an admin enters every cost.
    stockCostVnd: null,
  }));
  const subtotalVnd = items.reduce((total, { quantity, unitPriceVnd }) => total + quantity * unitPriceVnd, 0);
  const discountVnd = Math.min(order.discountVnd, subtotalVnd);
  const shippingDiscountVnd = Math.min(order.shippingDiscountVnd, order.shippingFeeVnd);
  return {
    ...order,
    id: index,
    subtotalVnd,
    discountVnd,
    shippingDiscountVnd,
    totalVnd: subtotalVnd - discountVnd + order.shippingFeeVnd - shippingDiscountVnd + order.taxVnd + (addsUp ? 0 : 1),
    lines: items,
    review:
      review === 'none'
        ? null
        : {
            isComplete: review === 'complete',
            unitCostsVnd: new Map(
              items.flatMap((item) => (item.unitCostVnd === null ? [] : [[item.id, item.unitCostVnd]])),
            ),
          },
  };
};

const randomFacts: fc.Arbitrary<IReportFacts> = fc.record({
  orders: fc.array(randomOrder, { maxLength: 12 }).map((orders) => orders.map(toOrder)),
  refunds: fc.array(
    fc.record({
      orderId: fc.integer({ min: 0, max: 5 }),
      createdAt: at,
      merchandiseVnd: amount,
      shippingVnd: amount,
    }),
    { maxLength: 4 },
  ),
  cash: fc.array(fc.record({ createdAt: at, amountVnd: fc.integer({ min: -90_000_000, max: 90_000_000 }) }), {
    maxLength: 6,
  }),
  restocks: fc.array(
    fc
      .record({
        restockedAt: at,
        quantity: fc.integer({ min: 1, max: 3 }),
        unitCostVnd: fc.option(amount, { freq: 6 }),
      })
      .map(({ unitCostVnd, ...rest }) => ({
        ...rest,
        costVnd: unitCostVnd === null ? null : unitCostVnd * rest.quantity,
      })),
    { maxLength: 3 },
  ),
  expenses: fc.array(
    fc.record({
      incurredAt: at,
      category: fc.constantFrom(...(['PACKAGING', 'SHIPPING', 'LABOUR', 'OPERATING', 'OTHER'] as const)),
      amountVnd: fc.integer({ min: -9_000_000, max: 9_000_000 }).filter((value) => value !== 0),
    }),
    { maxLength: 6 },
  ),
});

const PERIODS = [
  { from: '2026-10-01', to: '2026-10-31' },
  { from: '2026-09-01', to: '2026-11-01' },
  { from: '2026-08-20', to: '2026-12-05' },
  { from: '2026-10-25', to: '2026-10-25' },
];

// 300 made-up shops: more than the usual 5 seconds while other packages are tested at the same time.
it('counts every amount as the report of the live shop does', { timeout: 30_000 }, async () => {
  await fc.assert(
    fc.property(randomFacts, fc.constantFrom(...PERIODS), (facts, { from, to }) => {
      const period = periodOf({ from, to });
      const before = periodBefore(period);
      const expected = buildFinanceReport(asToday(facts), from, to);
      expect(comparable(summarize(facts, period))).toEqual(comparable(expected.current));
      expect(comparable(summarize(facts, before))).toEqual(comparable(expected.previous));
      expect([before.from, before.to]).toEqual([expected.previousFrom, expected.previousTo]);
      expect(seriesOf(facts, period)).toEqual({ granularity: expected.granularity, points: expected.series });
    }),
    { numRuns: 300 },
  );
});
