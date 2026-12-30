import { roundedRatio } from './rounding.js';

/** The whole profit in basis points: 1% is 100. */
export const FULL_SHARE_BPS = 10_000;

/** What stays in the business, rounded to a whole VND, and what the owner may take; together they are the profit. */
export const splitProfit = (
  eligibleVnd: number,
  reinvestBps: number,
): { readonly reinvestVnd: number; readonly withdrawVnd: number } => {
  const reinvestVnd = roundedRatio(eligibleVnd * reinvestBps, FULL_SHARE_BPS);
  return { reinvestVnd, withdrawVnd: eligibleVnd - reinvestVnd };
};
