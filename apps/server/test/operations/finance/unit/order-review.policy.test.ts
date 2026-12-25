import { expect, it } from 'vitest';
import { assertCoversOrder } from '#modules/operations/finance/policies/order-review.policy.js';

const LINES = [
  { id: 1, quantity: 2 },
  { id: 2, quantity: 1 },
];
const cost = (orderItemId: number, unitCostVnd: number | null = 100_000) => ({ orderItemId, unitCostVnd });

it('takes every line of the order once, with a cost or without', () => {
  expect(() => {
    assertCoversOrder([cost(2), cost(1, null)], LINES);
  }).not.toThrow();
});

it.each([
  ['a missing line', [cost(1)]],
  ['a line twice', [cost(1), cost(1)]],
  ['a line of another order', [cost(1), cost(3)]],
])('refuses %s', (_, costs) => {
  expect(() => {
    assertCoversOrder(costs, LINES);
  }).toThrow(/line/);
});

it('refuses a total nobody can compute exactly', () => {
  expect(() => {
    assertCoversOrder([cost(1, 1_000_000_000_000)], [{ id: 1, quantity: 10_000 }]);
  }).toThrow('too large');
});
