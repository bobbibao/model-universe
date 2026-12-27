import { roundedRatio } from './rounding.js';

/** Of the price the shop would sell the unit for. */
export const PAWN_LOAN_PERCENT = 50;

/** Compound, for each day the shop keeps the unit; the interest never grows beyond the loan. */
export const PAWN_DAILY_INTEREST_PERCENT = 0.3;

/** What the shop offers to lend before it has seen the unit. */
export const pawnLoanVnd = (sellingPriceVnd: number): number => roundedRatio(sellingPriceVnd * PAWN_LOAN_PERCENT, 100);
