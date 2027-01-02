import { allocateVnd } from '@mu/domain';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import type { ReturnReason } from './return.entity.js';

const HOUR_MS = 3_600_000;

/** What a return has to know of the order. */
interface ISoldLine {
  readonly id: number;
  readonly productName: string;
  readonly quantity: number;
  readonly unitPriceVnd: number;
}
export interface ISale {
  readonly status: string;
  readonly deliveredAt: Date | null;
  readonly returnWindowHours: number;
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly lines: readonly ISoldLine[];
}

export type ReturnRefusal = 'not_delivered' | 'window_ended';

export const returnDeadline = ({ status, deliveredAt, returnWindowHours }: ISale): Date | null =>
  status === 'DELIVERED' && deliveredAt ? new Date(deliveredAt.getTime() + returnWindowHours * HOUR_MS) : null;

/** Why a customer cannot return anything of the order now. */
export const returnRefusal = (sale: ISale, now: Date): ReturnRefusal | null => {
  const deadline = returnDeadline(sale);
  if (!deadline) return 'not_delivered';
  return now > deadline ? 'window_ended' : null;
};

/** What the customer paid for the goods of an order. */
export const paidForGoodsVnd = ({ subtotalVnd, discountVnd }: ISale): number => subtotalVnd - discountVnd;

const valueOf = ({ quantity, unitPriceVnd }: ISoldLine): number => quantity * unitPriceVnd;

/** By line: its value less its share of the discount of the order. */
export const paidPerLine = ({ lines, discountVnd }: ISale): ReadonlyMap<number, number> => {
  const values = lines.map((line) => ({ id: line.id, valueVnd: valueOf(line) }));
  const goodsVnd = values.reduce((sum, { valueVnd }) => sum + valueVnd, 0);
  const discounts = allocateVnd(Math.min(discountVnd, goodsVnd), values);
  return new Map(values.map(({ id, valueVnd }) => [id, valueVnd - (discounts.get(id) ?? 0)]));
};

/** The part of these units, rounded down: the most a customer can get back for them. */
export const paidForUnits = (sale: ISale, lineId: number, quantity: number): number => {
  const line = sale.lines.find(({ id }) => id === lineId);
  return line ? Math.floor(((paidPerLine(sale).get(lineId) ?? 0) * quantity) / line.quantity) : 0;
};

export interface IWantedReturn {
  readonly orderItemId: number;
  readonly quantity: number;
  readonly reason: ReturnReason;
}

/** Only an admin opens one after the time of the customer is over. */
export const assertReportable = (sale: ISale, now: Date, isByShop = false): void => {
  const refusal = returnRefusal(sale, now);
  if (refusal === 'not_delivered')
    throw new ConflictError('Only delivered goods can be returned.', { reason: 'RETURN_NOT_DELIVERED' });
  if (refusal === 'window_ended' && !isByShop)
    throw new ConflictError(
      `Goods can be returned within ${sale.returnWindowHours} hours of the delivery. Write to the shop.`,
      { reason: 'RETURN_TOO_LATE' },
    );
};

/** `requested`: by line, the units of earlier returns that were not rejected. */
export const assertGoodsLeft = (
  sale: ISale,
  requested: ReadonlyMap<number, number>,
  wanted: readonly IWantedReturn[],
): void => {
  if (new Set(wanted.map(({ orderItemId }) => orderItemId)).size !== wanted.length)
    throw new InvalidRequestError('Name each product once.');
  for (const { orderItemId, quantity } of wanted) {
    const line = sale.lines.find(({ id }) => id === orderItemId);
    if (!line) throw new InvalidRequestError('A product does not belong to this order.');
    const left = Math.max(0, line.quantity - (requested.get(orderItemId) ?? 0));
    if (quantity > left)
      throw new InvalidRequestError(`${line.productName}: at most ${left} can be returned.`, {
        reason: 'RETURN_QUANTITY',
      });
  }
};
