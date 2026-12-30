import { expect, it } from 'vitest';
import { type IStockedProduct, stockValue } from '#modules/operations/reporting/reports/stock-value.js';

const NOW = new Date('2026-10-25T05:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const product = (id: number, columns: Partial<IStockedProduct> = {}): IStockedProduct => ({
  id,
  name: `Kit ${id}`,
  stock: 2,
  valueVnd: 1_000_000,
  uncostedUnits: 0,
  lastReceivedAt: daysAgo(10),
  ...columns,
});

it('adds up what the shelf cost and says what nobody knows', () => {
  const products = [
    product(1),
    product(2, { valueVnd: 0, uncostedUnits: 2 }),
    product(3, { stock: 5, valueVnd: 2_500_000, lastReceivedAt: null }),
  ];
  expect(stockValue(products, NOW)).toEqual({
    asOf: NOW,
    units: 9,
    referenceValueVnd: 3_500_000,
    uncostedUnits: 2,
    undatedUnits: 5,
    aging: [],
  });
});

it('lists the eight that have been there longest, from 90 days on', () => {
  const old = Array.from({ length: 9 }, (_, index) => product(20 - index, { lastReceivedAt: daysAgo(100) }));
  const { aging } = stockValue(
    [...old, product(1, { lastReceivedAt: daysAgo(90) }), product(2, { lastReceivedAt: daysAgo(89) })],
    NOW,
  );
  expect(aging.map(({ id }) => id)).toEqual([12, 13, 14, 15, 16, 17, 18, 19]);
  expect(stockValue([product(1, { lastReceivedAt: daysAgo(90) })], NOW).aging).toHaveLength(1);
});
