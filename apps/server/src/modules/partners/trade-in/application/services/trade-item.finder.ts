import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { CATALOG, type ICatalog, type ICatalogProduct } from '../ports/catalog.interface.js';

/** A product a customer may take in a trade: the shop's own, for sale and in stock. */
@Injectable()
export class TradeItemFinder {
  constructor(@Inject(CATALOG) private readonly catalog: ICatalog) {}

  async lock(productId: number, transaction: ITransaction): Promise<ICatalogProduct> {
    const product = await this.catalog.lockProduct(productId, transaction);
    if (product?.partnerId !== null || product.isArchived || !product.isAvailable || product.stock < 1)
      throw new ConflictError('The product for this trade is not available.', { reason: 'TRADE_ITEM_UNAVAILABLE' });
    return product;
  }
}
