import { InvalidRequestError } from '#common/domain/errors.js';

/** They lower the profit of the day they belong to. */
export const PROFIT_COST_CATEGORIES = [
  'PACKAGING',
  'SHIPPING',
  'LABOUR',
  'OPERATING',
  'MARKETING',
  'TECHNOLOGY',
  'OTHER',
] as const;
/**
 * Money that leaves the shop and becomes something it owns. Goods lower the profit when they are sold, as their cost: here
 * they would lower it twice.
 */
const ASSET_CATEGORIES = ['PURCHASE', 'EQUIPMENT'] as const;
export const COST_CATEGORIES = [...PROFIT_COST_CATEGORIES, ...ASSET_CATEGORIES] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

/** How the owner looks at spending: goods, running the shop, and what is left. */
export const COST_GROUPS = ['PURCHASE', 'OPERATING', 'INVESTMENT_OTHER'] as const;
export type CostGroup = (typeof COST_GROUPS)[number];
export const costGroupOf = (category: CostCategory): CostGroup => {
  if (category === 'PURCHASE') return 'PURCHASE';
  return category === 'EQUIPMENT' || category === 'OTHER' ? 'INVESTMENT_OTHER' : 'OPERATING';
};

export const PAYMENT_METHODS = ['BANK_TRANSFER', 'CASH', 'E_WALLET', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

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
