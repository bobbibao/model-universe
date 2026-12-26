import { isSafeSalePercent } from '@mu/domain';
import { describe, expect, it } from 'vitest';
import {
  assertPeriod,
  DEFAULT_WEEKLY_RULE,
  type ISaleGoods,
  maximumPercent,
  planSale,
  planWeeklySale,
  saleWeek,
  weeklyPercent,
} from '#modules/customers/loyalty/domain/sales/sale-campaign.policy.js';

const goods = (changes: Partial<ISaleGoods> = {}): ISaleGoods => ({
  productId: 1,
  sku: 'A',
  listPriceVnd: 1_000_000,
  unitCostVnd: 100_000,
  stock: 1,
  ageDays: 200,
  discountPercent: 0,
  ...changes,
});
const rule = { ...DEFAULT_WEEKLY_RULE, enabled: true };

describe('a sale of chosen goods', () => {
  it('keeps the price and cost the decision was made on', () => {
    expect(planSale([goods()], 20)).toEqual([{ id: 1, sku: 'A', percent: 20, price: 1_000_000, costVnd: 100_000 }]);
  });

  it('refuses the whole sale when one product falls below the profit floor or has no cost', () => {
    for (const unitCostVnd of [0, 800_000])
      expect(() => planSale([goods(), goods({ sku: 'B', unitCostVnd })], 20)).toThrow('B');
  });

  it('lasts up to 90 days and ends in the future', () => {
    const now = new Date('2026-12-24T00:00:00Z');
    const isAccepted = (from: number, to: number) => {
      const at = (days: number) => new Date(now.getTime() + days * 86_400_000);
      try {
        assertPeriod(at(from), at(to), now);
        return true;
      } catch {
        return false;
      }
    };
    expect([isAccepted(-1, 1), isAccepted(0, 90), isAccepted(0, 91)]).toEqual([true, true, false]);
    expect([isAccepted(-2, 0), isAccepted(2, 2), isAccepted(2, 1)]).toEqual([false, false, false]);
  });
});

it('finds the deepest discount that keeps the profit floor', () => {
  for (const unitCostVnd of [0, 100_000, 400_000, 500_000, 700_000, 899_999, 950_000]) {
    const percent = maximumPercent(goods({ unitCostVnd }));
    const isSafe = (candidate: number) => isSafeSalePercent(1_000_000, unitCostVnd, candidate);
    expect(percent === 0 || isSafe(percent)).toBe(true);
    for (let deeper = percent + 1; deeper <= 25; deeper++) expect(isSafe(deeper)).toBe(false);
  }
});

describe('the weekly sale', () => {
  it('goes deeper the longer goods lie in the shop, within the limit of the rule', () => {
    const percentAt = (ageDays: number, maxPercent = 25) => weeklyPercent(goods({ ageDays }), maxPercent);
    expect([60, 89, 90, 119, 120].map((days) => percentAt(days))).toEqual([15, 15, 20, 20, 25]);
    expect(percentAt(200, 12)).toBe(12);
  });

  it('is never 10% or less', () => {
    const tight = goods({ unitCostVnd: 850_000 });
    expect(maximumPercent(tight)).toBeLessThanOrEqual(11);
    expect(weeklyPercent(goods({ unitCostVnd: 899_000 }), 25)).toBe(0);
  });

  it('takes the oldest goods, then those with more stock, and leaves out young ones and those on sale', () => {
    const picked = planWeeklySale(
      [
        goods({ productId: 1, ageDays: 59 }),
        goods({ productId: 2, ageDays: 60 }),
        goods({ productId: 3, ageDays: 300, discountPercent: 5 }),
        goods({ productId: 4, ageDays: 100, stock: 1 }),
        goods({ productId: 5, ageDays: 100, stock: 9 }),
        goods({ productId: 6, ageDays: 100, stock: 9 }),
      ],
      { ...rule, productLimit: 3 },
    );
    expect(picked.map(({ id }) => id)).toEqual([5, 6, 4]);
    expect(picked[0]).toMatchObject({ ageDays: 100, percent: 20 });
  });

  it('starts its week on Monday in Vietnam', () => {
    const monday = { key: 'weekly:2026-12-20T17:00:00.000Z', title: 'Ưu đãi tuần 2026-12-21' };
    for (const time of ['2026-12-20T17:00:00Z', '2026-12-24T03:00:00Z', '2026-12-27T16:59:59Z'])
      expect(saleWeek(new Date(time))).toEqual({ ...monday, endsAt: new Date('2026-12-27T17:00:00Z') });
    expect(saleWeek(new Date('2026-12-20T16:59:59Z')).title).toBe('Ưu đãi tuần 2026-12-14');
  });
});
