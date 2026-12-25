import { InvalidRequestError } from '#common/domain/errors.js';

export interface ILineCost {
  readonly orderItemId: number;
  /** What the shop paid for one unit; `null` while nobody knows. */
  readonly unitCostVnd: number | null;
}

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
