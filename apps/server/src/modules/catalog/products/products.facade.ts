import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import {
  type ISaleItemRepository,
  type IStockChange,
  SALE_ITEM_REPOSITORY,
} from './application/ports/sale-item.repository.interface.js';
import type { ISaleItem } from './domain/sale-item.js';

const byId = (items: readonly ISaleItem[]): ReadonlyMap<number, ISaleItem> =>
  new Map(items.map((item) => [item.id, item]));

/** What other modules may ask of products. */
@Injectable()
export class ProductsFacade {
  constructor(@Inject(SALE_ITEM_REPOSITORY) private readonly items: ISaleItemRepository) {}

  /** By product id; an unknown id is missing. Also finds what is no longer sold, see `isSellable`. */
  async findSaleItems(
    productIds: readonly number[],
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, ISaleItem>> {
    return byId(await this.items.find(productIds, transaction));
  }

  /** The same, and nobody else changes price, state or stock of these products until the transaction ends. */
  async lockSaleItems(
    productIds: readonly number[],
    transaction: ITransaction,
  ): Promise<ReadonlyMap<number, ISaleItem>> {
    return byId(await this.items.lock(productIds, transaction));
  }

  /** Only for `inventory`, which writes the stock ledger with it. Other modules use `StockFacade`. */
  changeStock(change: IStockChange, transaction: ITransaction): Promise<number | null> {
    return this.items.changeStock(change, transaction);
  }
}
