import { allocateVnd } from '@mu/domain';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import type { IReturnLine } from './return.entity.js';
import { type ISale, paidForGoodsVnd, paidForUnits, paidPerLine } from './return.policy.js';

export interface ILineRefund {
  readonly orderItemId: number;
  readonly merchandiseVnd: number;
}

export interface IRefundAmounts {
  readonly merchandiseVnd: number;
  readonly shippingVnd: number;
  /** How much of `merchandiseVnd` is for which line; `null` when nobody said so. */
  readonly lineRefunds: readonly ILineRefund[] | null;
}

export interface IRefundableSale extends ISale {
  readonly paymentStatus: string;
  readonly shippingFeeVnd: number;
  /** What a voucher took off the fee: the customer never paid it. */
  readonly shippingDiscountVnd: number;
}

const total = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);

/** What went back for a line so far. An order with one line needs no allocation. */
const refundedForLine = (sale: ISale, earlier: readonly IRefundAmounts[], lineId: number): number =>
  total(
    earlier.map(({ lineRefunds, merchandiseVnd }) => {
      if (lineRefunds)
        return total(lineRefunds.filter((part) => part.orderItemId === lineId).map((part) => part.merchandiseVnd));
      if (sale.lines.length > 1 && merchandiseVnd > 0)
        throw new ConflictError('An earlier refund of this order does not say for which goods it was.', {
          reason: 'REFUND_NOT_ALLOCATED',
        });
      return merchandiseVnd;
    }),
  );

const assertLineRefunds = (sale: ISale, earlier: readonly IRefundAmounts[], refund: IRefundAmounts): void => {
  const parts = refund.lineRefunds ?? [];
  if (
    new Set(parts.map(({ orderItemId }) => orderItemId)).size !== parts.length ||
    total(parts.map(({ merchandiseVnd }) => merchandiseVnd)) !== refund.merchandiseVnd
  )
    throw new InvalidRequestError('Name each line once; together they are the whole refund for the goods.');
  const paid = paidPerLine(sale);
  for (const { orderItemId, merchandiseVnd } of parts) {
    const paidVnd = paid.get(orderItemId);
    if (paidVnd === undefined) throw new InvalidRequestError('A line does not belong to this order.');
    if (merchandiseVnd + refundedForLine(sale, earlier, orderItemId) > paidVnd)
      throw new InvalidRequestError('More would go back for a line than the customer paid for it.', {
        reason: 'REFUND_TOO_HIGH',
      });
  }
};

export interface IRefundLeft {
  readonly merchandiseVnd: number;
  readonly shippingVnd: number;
}

const isRefundable = ({ paymentStatus, status }: IRefundableSale): boolean =>
  paymentStatus === 'PAID' && status === 'DELIVERED';

/** What the shop can still give back of a sale. */
export const refundLeft = (sale: IRefundableSale, earlier: readonly IRefundAmounts[]): IRefundLeft =>
  isRefundable(sale)
    ? {
        merchandiseVnd: paidForGoodsVnd(sale) - total(earlier.map(({ merchandiseVnd }) => merchandiseVnd)),
        // An earlier refund may have been higher, by the limit of its time.
        shippingVnd: Math.max(
          0,
          sale.shippingFeeVnd - sale.shippingDiscountVnd - total(earlier.map(({ shippingVnd }) => shippingVnd)),
        ),
      }
    : { merchandiseVnd: 0, shippingVnd: 0 };

/** All refunds of a sale together never give back more than was paid, for the goods and for the shipping. */
export const assertRefundPossible = (
  sale: IRefundableSale,
  earlier: readonly IRefundAmounts[],
  refund: IRefundAmounts,
): void => {
  if (!isRefundable(sale))
    throw new ConflictError('Only a delivered and paid order has a refund of its sale.', { reason: 'ORDER_NOT_PAID' });
  if (refund.lineRefunds) assertLineRefunds(sale, earlier, refund);
  const left = refundLeft(sale, earlier);
  if (refund.merchandiseVnd > left.merchandiseVnd || refund.shippingVnd > left.shippingVnd)
    throw new InvalidRequestError('More would go back than the customer paid.', { reason: 'REFUND_TOO_HIGH' });
};

/** Divides an agreed refund over the returned goods, by what is left of their price. */
export const allocateToReturned = (
  refundVnd: number,
  sale: ISale,
  returned: readonly IReturnLine[],
  earlier: readonly IRefundAmounts[],
): ILineRefund[] => {
  const left = returned.map(({ orderItemId, quantity }) => ({
    id: orderItemId,
    valueVnd: Math.max(0, paidForUnits(sale, orderItemId, quantity) - refundedForLine(sale, earlier, orderItemId)),
  }));
  if (refundVnd > total(left.map(({ valueVnd }) => valueVnd)))
    throw new ConflictError('The agreed refund is more than what is left of the price of the returned goods.', {
      reason: 'REFUND_TOO_HIGH',
    });
  const parts = allocateVnd(refundVnd, left);
  return left.map(({ id }) => ({ orderItemId: id, merchandiseVnd: parts.get(id) ?? 0 }));
};

/** The same refund sent twice; anything else with its reference is another one. */
export const isSameRefund = (recorded: IRefundAmounts, refund: IRefundAmounts): boolean => {
  const key = ({ merchandiseVnd, shippingVnd, lineRefunds }: IRefundAmounts) =>
    JSON.stringify([
      merchandiseVnd,
      shippingVnd,
      lineRefunds &&
        [...lineRefunds]
          .sort((a, b) => a.orderItemId - b.orderItemId)
          .map((part) => [part.orderItemId, part.merchandiseVnd]),
    ]);
  return key(recorded) === key(refund);
};
