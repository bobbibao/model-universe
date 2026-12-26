import { roundedRatio } from './rounding.js';

/** Of the price the shop would sell the unit for. */
export const PAWN_LOAN_PERCENT = 50;

/** What the shop offers to lend before it has seen the unit. */
export const pawnLoanVnd = (sellingPriceVnd: number): number => roundedRatio(sellingPriceVnd * PAWN_LOAN_PERCENT, 100);
