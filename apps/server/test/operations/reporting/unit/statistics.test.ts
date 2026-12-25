import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { periodOf } from '#common/domain/period.js';
import { rankProducts, type RankedProduct } from '#modules/operations/reporting/reports/product-statistics.report.js';
import { bandsOf, bucketsOf, granularityOf, segmentOf } from '#modules/operations/reporting/reports/statistics.js';

// The statistics of the live shop, which keeps its own copy until cutover. Loaded without its types.
interface ITodaysCustomer {
  readonly orders: number;
  readonly firstOrderAt: string | null;
  readonly lastOrderAt: string | null;
  readonly lastSeenAt: string | null;
}
const load = async (file: string): Promise<unknown> => import(`../../../../../web-ecommerce/src/shared/${file}.ts`);
const today = (await load('analytics')) as {
  readonly bucketKeys: (from: string, to: string, granularity: string) => string[];
  readonly granularityOf: (days: number) => string;
  readonly customerSegment: (customer: ITodaysCustomer, start: Date, end: Date) => string;
};

const day = fc.date({ min: new Date('2024-01-01'), max: new Date('2027-12-31'), noInvalidDate: true });
const period = fc.tuple(day, fc.integer({ min: 0, max: 365 })).map(([start, length]) => {
  const from = start.toISOString().slice(0, 10);
  const to = new Date(Date.parse(from) + length * 86_400_000).toISOString().slice(0, 10);
  return periodOf({ from, to });
});

describe('the points of a chart', () => {
  it('are those of the live shop', async () => {
    await fc.assert(
      fc.property(period, (chosen) => {
        const granularity = granularityOf(chosen);
        expect(granularity).toBe(today.granularityOf(chosen.days));
        expect(bucketsOf(chosen, granularity)).toEqual(today.bucketKeys(chosen.from, chosen.to, granularity));
      }),
    );
  });
});

describe('the segment of a customer', () => {
  it('is the one of the live shop', async () => {
    const agoDays = fc.integer({ min: 0, max: 400 });
    await fc.assert(
      fc.property(period, fc.option(fc.tuple(agoDays, agoDays)), fc.option(agoDays), (chosen, orders, seen) => {
        const before = (days: number) => new Date(chosen.endsAt.getTime() - days * 86_400_000);
        const firstOrderAt = orders && before(Math.max(...orders));
        const lastOrderAt = orders && before(Math.min(...orders));
        const lastSeenAt = seen === null ? null : before(seen);
        const todays = today.customerSegment(
          {
            orders: orders ? 2 : 0,
            firstOrderAt: firstOrderAt?.toISOString() ?? null,
            lastOrderAt: lastOrderAt?.toISOString() ?? null,
            lastSeenAt: lastSeenAt?.toISOString() ?? null,
          },
          chosen.startsAt,
          chosen.endsAt,
        );
        expect(segmentOf({ firstOrderAt, lastOrderAt, lastSeenAt }, chosen)).toBe(todays.replace('atRisk', 'at_risk'));
      }),
    );
  });
});

it('names the edges of a band, the lowest first', () => {
  const rows = [
    { band: 2, count: 1, amountVnd: 9 },
    { band: 0, count: 3, amountVnd: 2 },
  ];
  expect(bandsOf([10, 20], rows)).toEqual([
    { from: 0, to: 10, count: 3, amountVnd: 2 },
    { from: 20, to: null, count: 1, amountVnd: 9 },
  ]);
});

describe('the lists of products', () => {
  const product = (productId: number, figures: Partial<RankedProduct>): RankedProduct => ({
    ...{ productId, name: 'RX-78-2', imageUrl: '/a.webp', stock: 1, isArchived: false, isDuplicate: false },
    ...{ units: 0, netSalesVnd: 0, views: 0, cartAdds: 0, wishes: 0, soldIn90Days: 0, costVnd: null },
    ...figures,
  });
  const idsOf = (list: readonly RankedProduct[]) => list.map(({ productId }) => productId);

  it('put each product where it belongs', () => {
    const lists = rankProducts([
      product(1, { units: 1, netSalesVnd: 500, views: 3 }),
      product(2, { units: 1, netSalesVnd: 900, isArchived: true }),
      product(3, { views: 9 }),
      product(4, { views: 2, stock: 0 }),
      product(5, { cartAdds: 1, stock: 0 }),
      product(6, { cartAdds: 5, stock: 0, isDuplicate: true }),
      product(7, { wishes: 2, views: 1, isArchived: true }),
      product(8, { wishes: 1 }),
    ]);
    expect(idsOf(lists.bestSellers)).toEqual([2, 1]);
    expect(idsOf(lists.viewedNotSold)).toEqual([3]);
    expect(idsOf(lists.toRestock)).toEqual([5, 4]);
    expect(idsOf(lists.mostWished)).toEqual([8]);
    expect(idsOf(lists.interest)).toEqual([1, 2, 3, 4, 7]);
  });
});
