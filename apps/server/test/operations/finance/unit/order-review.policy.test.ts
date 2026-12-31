import { expect, it } from 'vitest';
import {
  assertCostsKnown,
  assertCoversOrder,
  stockCostOf,
} from '#modules/operations/finance/policies/order-review.policy.js';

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

it('knows the cost of a line from the stock only when it knows that of every unit', () => {
  const costs = [
    { orderId: 1, productId: 5, quantity: 2, costVnd: 1_700_000 },
    { orderId: 2, productId: 5, quantity: 1, costVnd: 900_000 },
    { orderId: 1, productId: 6, quantity: 1, costVnd: null },
  ];
  const costOf = (productId: number, quantity: number) => stockCostOf(1, { productId, quantity }, costs);
  expect([costOf(5, 2), costOf(5, 3), costOf(6, 1), costOf(7, 1)]).toEqual([1_700_000, null, null, null]);
});

it('is complete with the costs of the stock, and asks for the others', () => {
  const lines = [
    { id: 1, stockCostVnd: 1_700_000 },
    { id: 2, stockCostVnd: null },
  ];
  expect(() => {
    assertCostsKnown([cost(1, null), cost(2, 0)], lines);
  }).not.toThrow();
  expect(() => {
    assertCostsKnown([cost(1), cost(2, null)], lines);
  }).toThrow('Enter the cost');
});
