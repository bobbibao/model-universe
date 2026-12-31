import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { ProductsFacade } from '../../../../catalog/products/index.js';

/** Throws unless all of them are goods of the shop itself: partners sell theirs without the gifts of the shop. */
export const assertProducts = async (
  products: ProductsFacade,
  productIds: readonly number[],
  transaction: ITransaction,
): Promise<void> => {
  if (productIds.length === 0) return;
  const found = await products.findSaleItems(productIds, transaction);
  if (productIds.some((id) => found.get(id)?.partnerId !== null))
    throw new InvalidRequestError('Choose products of the shop.', { reason: 'GIFT_PRODUCT_INVALID' });
};
