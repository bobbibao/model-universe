import { expect, it } from 'vitest';
import { HIGHEST_BUYBACK_PERCENT, pawnLoanVnd } from '../src/index.js';

it('lends half of the selling price, a half VND rounded up', () => {
  expect([1_000_000, 500_001, 0].map(pawnLoanVnd)).toEqual([500_000, 250_001, 0]);
});

it('pays 83% for a unit at most', () => {
  expect(HIGHEST_BUYBACK_PERCENT).toBe(83);
});
