import { describe, expect, it } from 'vitest';
import { type CostBasis, expenseAmountVnd, MAX_COST_VND } from '#modules/operations/finance/policies/expense.policy.js';

describe('the amount of an expense', () => {
  it.each<[CostBasis, number, number, number]>([
    ['QUANTITY', 1.5, 4_000, 6_000],
    // 1.005 x 100 is 100.49999999999999 for a computer.
    ['QUANTITY', 1.005, 100, 101],
    ['QUANTITY', 0.001, 499, 0],
    ['QUANTITY', 0.001, 500, 1],
    ['PARCEL', 3, 25_000, 75_000],
    ['ORDER', 1, 0, 0],
    ['ACTUAL', 1, MAX_COST_VND, MAX_COST_VND],
    ['QUANTITY', 1_000_000, 1_000_000, MAX_COST_VND],
  ])('%s: %d x %d is %d', (basis, quantity, unitCostVnd, amountVnd) => {
    expect(expenseAmountVnd(basis, quantity, unitCostVnd)).toBe(amountVnd);
  });

  it.each<[CostBasis, number]>([
    ['ORDER', 2],
    ['ACTUAL', 0.5],
    ['PARCEL', 1.5],
  ])('refuses a quantity that does not fit %s', (basis, quantity) => {
    expect(() => expenseAmountVnd(basis, quantity, 1_000)).toThrow('does not fit');
  });

  it('has a limit', () => {
    expect(() => expenseAmountVnd('QUANTITY', 2, MAX_COST_VND)).toThrow('above the limit');
  });
});
