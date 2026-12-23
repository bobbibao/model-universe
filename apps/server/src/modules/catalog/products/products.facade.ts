import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import {
  type IReceivableProductRepository,
  type IUnitReceipt,
  RECEIVABLE_PRODUCT_REPOSITORY,
} from './application/ports/receivable-product.repository.interface.js';
import {
  type ISaleItemRepository,
  type IStockChange,
  SALE_ITEM_REPOSITORY,
} from './application/ports/sale-item.repository.interface.js';
import { assertReceivable, assertUnitReceivable } from './domain/receiving.policy.js';
import type { ISaleItem } from './domain/sale-item.js';

const byId = (items: readonly ISaleItem[]): ReadonlyMap<number, ISaleItem> =>
  new Map(items.map((item) => [item.id, item]));

/** What other modules may ask of products. */
@Injectable()
export class ProductsFacade {
  constructor(
    @Inject(SALE_ITEM_REPOSITORY) private readonly items: ISaleItemRepository,
    @Inject(RECEIVABLE_PRODUCT_REPOSITORY) private readonly receivable: IReceivableProductRepository,
  ) {}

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

  /**
   * Only for `inventory`: checks that goods may come in as these products, locks them and keeps the price of this receipt
   * as their latest cost. The stock changes through the ledger.
   */
  async recordReceipt(
    lines: readonly { readonly productId: number; readonly importPriceVnd: number }[],
    transaction: ITransaction,
  ): Promise<void> {
    const products = await this.receivable.lock(
      lines.map(({ productId }) => productId),
      transaction,
    );
    if (products.length !== lines.length)
      throw new InvalidRequestError('A product does not exist.', { reason: 'PRODUCT_NOT_FOUND' });
    products.forEach(assertReceivable);
    for (const { productId, importPriceVnd } of lines)
      await this.receivable.saveImportPrice(productId, importPriceVnd, transaction);
  }

  /** The same for one unit of a customer. */
  async recordUnitReceipt(receipt: IUnitReceipt, transaction: ITransaction): Promise<void> {
    const [product] = await this.receivable.lock([receipt.productId], transaction);
    if (!product) throw new InvalidRequestError('The product does not exist.', { reason: 'PRODUCT_NOT_FOUND' });
    assertUnitReceivable(product);
    await this.receivable.saveUnitReceipt(receipt, transaction);
  }

  /** Whether a product names this supplier. */
  hasProductsOf(supplierId: number, transaction: ITransaction): Promise<boolean> {
    return this.receivable.hasAnyOfSupplier(supplierId, transaction);
  }
}
