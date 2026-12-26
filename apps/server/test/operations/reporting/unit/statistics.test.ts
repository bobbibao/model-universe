import { describe, expect, it } from 'vitest';
import { periodOf } from '#common/domain/period.js';
import { rankProducts, type RankedProduct } from '#modules/operations/reporting/reports/product-statistics.report.js';
import { bandsOf, bucketsOf, granularityOf, segmentOf } from '#modules/operations/reporting/reports/statistics.js';

const days = (from: string, to: string) => periodOf({ from, to });

describe('the points of a chart', () => {
  it('are days for up to 92 of them, then months', () => {
    expect(granularityOf(days('2026-07-01', '2026-09-30'))).toBe('day');
    expect(granularityOf(days('2026-07-01', '2026-10-01'))).toBe('month');
  });

  it('are all there, also without a sale', () => {
    expect(bucketsOf(days('2026-10-30', '2026-11-02'), 'day')).toEqual([
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ]);
    expect(bucketsOf(days('2026-10-15', '2027-01-02'), 'month')).toEqual(['2026-10', '2026-11', '2026-12', '2027-01']);
  });
});

it('sees by the last order whether a customer is still there', () => {
  const period = days('2026-10-01', '2026-10-31');
  const before = (count: number) => new Date(period.endsAt.getTime() - count * 86_400_000);
  const segment = (first: number | null, last: number | null, seen: number | null = null) =>
    segmentOf(
      {
        firstOrderAt: first === null ? null : before(first),
        lastOrderAt: last === null ? null : before(last),
        lastSeenAt: seen === null ? null : before(seen),
      },
      period,
    );
  expect(segment(5, 1)).toBe('new');
  expect([90, 91, 180, 181].map((last) => segment(400, last))).toEqual(['active', 'at_risk', 'at_risk', 'lapsed']);
  expect([30, 31, null].map((seen) => segment(null, null, seen))).toEqual(['browsing', 'dormant', 'dormant']);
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
