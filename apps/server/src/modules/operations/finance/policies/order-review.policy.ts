import { InvalidRequestError } from '#common/domain/errors.js';
import type { ICostOfGoods } from '../../../catalog/inventory/index.js';

export interface ILineCost {
  readonly orderItemId: number;
  /** What the shop paid for one unit; `null` while nobody knows. */
  readonly unitCostVnd: number | null;
}

/** What the units of a line cost by the stock; `null` when it does not know that of every unit. */
export const stockCostOf = (
  orderId: number,
  { productId, quantity }: { readonly productId: number; readonly quantity: number },
  costs: readonly ICostOfGoods[],
): number | null =>
  costs.find((cost) => cost.orderId === orderId && cost.productId === productId && cost.quantity === quantity)
    ?.costVnd ?? null;

/** Every line of the order once, with a total that stays a safe whole number. */
export const assertCoversOrder = (
  costs: readonly ILineCost[],
  lines: readonly { readonly id: number; readonly quantity: number }[],
): void => {
  const quantities = new Map(lines.map(({ id, quantity }) => [id, quantity]));
  if (costs.length !== lines.length || new Set(costs.map(({ orderItemId }) => orderItemId)).size !== lines.length)
    throw new InvalidRequestError('Name every line of the order once.', { reason: 'ORDER_LINES_INCOMPLETE' });
  for (const { orderItemId, unitCostVnd } of costs) {
    const quantity = quantities.get(orderItemId);
    if (quantity === undefined)
      throw new InvalidRequestError('A line does not belong to the order.', { reason: 'ORDER_LINES_INCOMPLETE' });
    if (!Number.isSafeInteger((unitCostVnd ?? 0) * quantity))
      throw new InvalidRequestError('The cost of a line is too large.', { reason: 'COST_TOO_LARGE' });
  }
};

/** The costs of an order are complete once the admin or the stock knows that of every line. */
export const assertCostsKnown = (
  costs: readonly ILineCost[],
  lines: readonly { readonly id: number; readonly stockCostVnd: number | null }[],
): void => {
  const unknown = new Set(lines.filter(({ stockCostVnd }) => stockCostVnd === null).map(({ id }) => id));
  if (costs.some(({ orderItemId, unitCostVnd }) => unitCostVnd === null && unknown.has(orderItemId)))
    throw new InvalidRequestError('Enter the cost of every line first.', { reason: 'LINE_COST_MISSING' });
};
