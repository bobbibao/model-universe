import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { type ITradeProduct, TradeProductsFacade } from '../../../../../catalog/products/index.js';

/** A product a customer may take in a trade: the shop's own, for sale and in stock. */
@Injectable()
export class TradeItemFinder {
  constructor(private readonly products: TradeProductsFacade) {}

  async lock(productId: number, transaction: ITransaction): Promise<ITradeProduct> {
    const product = await this.products.lock(productId, transaction);
    if (product?.partnerId !== null || product.isArchived || !product.isAvailable || product.stock < 1)
      throw new ConflictError('The product for this trade is not available.', { reason: 'TRADE_ITEM_UNAVAILABLE' });
    return product;
  }
}
