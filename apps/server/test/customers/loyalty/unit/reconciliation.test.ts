import { expect, it } from 'vitest';
import {
  countProblems,
  previousShopDay,
} from '#modules/customers/loyalty/domain/reconciliation/reconciliation.policy.js';

it.each([
  // 23:59 in the shop, then midnight.
  ['2026-12-24T16:59:59.999Z', '2026-12-23', '2026-12-22T17:00:00.000Z', '2026-12-23T17:00:00.000Z'],
  ['2026-12-24T17:00:00.000Z', '2026-12-24', '2026-12-23T17:00:00.000Z', '2026-12-24T17:00:00.000Z'],
  ['2026-12-31T17:00:00.000Z', '2026-12-31', '2026-12-30T17:00:00.000Z', '2026-12-31T17:00:00.000Z'],
])('takes the day of the shop before %s', (now, day, start, end) => {
  expect(previousShopDay(new Date(now))).toEqual({ day, start: new Date(start), end: new Date(end) });
});

it('counts the problems of every kind', () => {
  const problems = { negativeProfitOrderIds: [1, 2], doubleEarnedOrderIds: [3], changedPriceProductIds: [] };
  expect(countProblems(problems)).toBe(3);
});
