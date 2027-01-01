import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import type { IReplacement, IReturnLine, ISupportTerms } from './return.entity.js';
import { type ISale, paidForGoodsVnd } from './return.policy.js';

/** The goods on the shelf that could replace something. */
export interface IShelfItem extends Omit<IReplacement, 'productId' | 'quantity'> {
  readonly id: number;
  readonly stock: number;
  readonly isSellable: boolean;
}

/** Money goes back only for a paid order, and never more than its goods cost. */
export const assertRefundOffer = (
  { outcome, refundVnd }: Pick<ISupportTerms, 'outcome' | 'refundVnd'>,
  sale: ISale & { readonly paymentStatus: string },
  returned: readonly IReturnLine[],
): void => {
  const paidVnd = paidForGoodsVnd(sale);
  if (refundVnd < 1 || refundVnd > paidVnd)
    throw new InvalidRequestError(`From 1 to ${paidVnd} VND can go back for the goods of this order.`, {
      reason: 'REFUND_TOO_HIGH',
    });
  if (sale.paymentStatus !== 'PAID')
    throw new ConflictError('Confirm first that the order was paid.', { reason: 'ORDER_NOT_PAID' });
  if (outcome !== 'full_refund') return;
  const quantities = new Map(returned.map(({ orderItemId, quantity }) => [orderItemId, quantity]));
  if (refundVnd !== paidVnd || sale.lines.some(({ id, quantity }) => quantities.get(id) !== quantity))
    throw new InvalidRequestError('A full refund gives back the whole price for all goods of the order.', {
      reason: 'REFUND_NOT_FULL',
    });
};

const OUT_OF_STOCK = { reason: 'REPLACEMENT_UNAVAILABLE' };

export const replacementFrom = (item: IShelfItem | undefined, quantity: number): IReplacement => {
  if (!item?.isSellable || item.stock < quantity)
    throw new ConflictError('Choose a product that is on sale and in stock.', OUT_OF_STOCK);
  const { id, name, sku, imageUrl, condition, scale, defects, includedAccessories, assemblyState, boxCondition } = item;
  return {
    productId: id,
    name,
    sku,
    imageUrl,
    quantity,
    condition,
    scale,
    defects,
    includedAccessories,
    assemblyState,
    boxCondition,
  };
};

/** The customer accepted what the shop described, so nothing of it may have changed. */
export const assertSameReplacement = (offered: IReplacement, item: IShelfItem | undefined): void => {
  const current = replacementFrom(item, offered.quantity);
  const isSame = (Object.keys(current) as (keyof IReplacement)[]).every(
    (key) => JSON.stringify(current[key]) === JSON.stringify(offered[key]),
  );
  if (!isSame)
    throw new ConflictError('The replacement changed. The shop has to make another offer.', {
      reason: 'REPLACEMENT_CHANGED',
    });
};
