// Prices of the first shop. S is what a member pays, R = ROUND(S / 0.9) the list price on the web, C the unit cost.
// Whole VND, rounded half up.

import { roundedRatio } from './rounding.js';

const MEMBER_PERCENT = 10;
export const MAX_SALE_PERCENT = 25;
/** Share of the standard profit S − C a sale of one product must keep. */
const KEPT_PROFIT_PERCENT = 80;

const roundedShare = (amountVnd: number, numerator: number, denominator: number): number =>
  roundedRatio(amountVnd * numerator, denominator);

/** R of a selling price S. `memberPriceVnd` gives back exactly S. */
export const listPriceVnd = (sellingPriceVnd: number): number => roundedShare(sellingPriceVnd, 10, 9);

export const memberPriceVnd = (listVnd: number): number => listVnd - roundedShare(listVnd, MEMBER_PERCENT, 100);

export const discountedPriceVnd = (listVnd: number, percent: number): number =>
  listVnd - Math.round((listVnd * percent) / 100);

/** Whether the shop may put one product on sale at this whole percentage without giving away its profit floor. */
export const isSafeSalePercent = (listVnd: number, unitCostVnd: number, percent: number): boolean => {
  if (!Number.isInteger(percent) || percent < 1 || percent > MAX_SALE_PERCENT || listVnd < 1 || unitCostVnd <= 0)
    return false;
  const standardProfitVnd = memberPriceVnd(listVnd) - unitCostVnd;
  if (standardProfitVnd <= 0) return false;
  const profitVnd = listVnd - roundedShare(listVnd, percent, 100) - unitCostVnd;
  return profitVnd >= Math.ceil((standardProfitVnd * KEPT_PROFIT_PERCENT) / 100);
};
