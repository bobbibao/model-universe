import { InvalidRequestError } from '#common/domain/errors.js';

export const COST_CATEGORIES = ['PACKAGING', 'SHIPPING', 'LABOUR', 'OPERATING', 'OTHER'] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

/** How a cost is counted: once per order, per parcel, by a quantity of material, or as the invoice says. */
export const COST_BASES = ['ORDER', 'PARCEL', 'QUANTITY', 'ACTUAL'] as const;
export type CostBasis = (typeof COST_BASES)[number];

/** Of one entry and of one unit. */
export const MAX_COST_VND = 1_000_000_000_000;
export const MAX_COST_QUANTITY = 1_000_000;

/** The price of this quantity, which has at most 3 decimals, rounded half up to a whole VND. */
export const expenseAmountVnd = (basis: CostBasis, quantity: number, unitCostVnd: number): number => {
  if (
    ((basis === 'ORDER' || basis === 'ACTUAL') && quantity !== 1) ||
    (basis === 'PARCEL' && !Number.isInteger(quantity))
  )
    throw new InvalidRequestError('The quantity does not fit the way this cost is counted.', {
      reason: 'QUANTITY_DOES_NOT_FIT_BASIS',
    });
  if (quantity * unitCostVnd > MAX_COST_VND)
    throw new InvalidRequestError('The amount is above the limit of one expense.', { reason: 'EXPENSE_TOO_LARGE' });
  // In thousandths of a unit: whole numbers, so 1.005 x 100 is 101 and not 100.
  return Math.floor((Math.round(quantity * 1000) * unitCostVnd + 500) / 1000);
};
