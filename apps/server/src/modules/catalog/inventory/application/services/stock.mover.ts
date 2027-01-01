import type { StockCostMethod } from '@mu/domain';
import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../../../products/index.js';
import { OutOfStockError } from '../../domain/out-of-stock.error.js';
import { firstUnits, type ILotUnits, knownCostVnd, lotsForSale } from '../../domain/stock-lot.js';
import type { IStockCause, IStockItem } from '../../domain/stock-movement.js';
import { type IStockLotRepository, STOCK_LOT_REPOSITORY } from '../ports/stock-lot.repository.interface.js';
import { type IStockLedger, STOCK_LEDGER } from '../ports/stock.ledger.interface.js';

/** Changes the stock of a product, its lots and the ledger, always together. */
@Injectable()
export class StockMover {
  constructor(
    private readonly products: ProductsFacade,
    @Inject(STOCK_LEDGER) private readonly ledger: IStockLedger,
    @Inject(STOCK_LOT_REPOSITORY) private readonly lots: IStockLotRepository,
  ) {}

  /** Takes units in the chosen order, or throws `OutOfStockError`. Answers with what they were bought for. */
  async takeOut(
    { productId, quantity }: IStockItem,
    cause: IStockCause,
    transaction: ITransaction,
    method: StockCostMethod = 'FIFO',
  ): Promise<ILotUnits[]> {
    await this.coverWithLots([productId], transaction);
    await this.change(productId, -quantity, cause, transaction);
    const lots = await this.lots.listLeft(productId, transaction);
    const units = firstUnits(lotsForSale(lots, method), quantity);
    await this.lots.take(units, { cause, owner: cause }, transaction);
    return units;
  }

  /** Units the shop bought. Cover the earlier ones before the new price is on the product. */
  async takeIn(
    productId: number,
    units: readonly ILotUnits[],
    cause: IStockCause,
    transaction: ITransaction,
  ): Promise<void> {
    const quantity = units.reduce((total, lot) => total + lot.quantity, 0);
    for (const lot of units) await this.lots.add(productId, lot, transaction);
    await this.change(productId, quantity, cause, transaction);
  }

  /** Units go back into the lots their owner took them from. Those of no lot count with the latest price. */
  async putBack(
    { productId, quantity }: IStockItem,
    { cause, owner }: { readonly cause: IStockCause; readonly owner: IStockCause },
    transaction: ITransaction,
  ): Promise<void> {
    await this.change(productId, quantity, cause, transaction);
    const units = firstUnits(await this.lots.listOwned(owner, productId, transaction), quantity);
    await this.lots.giveBack(units, { cause, owner }, transaction);
    await this.coverWithLots([productId], transaction);
  }

  /**
   * Locks the products and makes one lot of the units that no lot holds, at the price of the latest receipt: goods from
   * before the lots, and what a count found. A partner's goods cost the shop nothing it knows of, so they have none.
   */
  async coverWithLots(productIds: readonly number[], transaction: ITransaction): Promise<void> {
    const products = await this.products.lockSaleItems(productIds, transaction);
    for (const { id, partnerId, stock, importPriceVnd } of products.values()) {
      if (partnerId !== null) continue;
      const lots = await this.lots.listLeft(id, transaction);
      const quantity = stock - lots.reduce((total, lot) => total + lot.quantity, 0);
      const unitCostVnd = knownCostVnd(importPriceVnd);
      if (quantity > 0) await this.lots.add(id, { quantity, unitCostVnd, receivedAt: new Date() }, transaction);
    }
  }

  private async change(
    productId: number,
    quantityChange: number,
    cause: IStockCause,
    transaction: ITransaction,
  ): Promise<void> {
    const stockAfter = await this.products.changeStock({ productId, stock: quantityChange }, transaction);
    if (stockAfter === null) throw new OutOfStockError(productId);
    await this.ledger.record({ productId, quantityChange, stockAfter, cause }, transaction);
  }
}
