import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../products/index.js';
import { type IStockLedger, STOCK_LEDGER } from './application/ports/stock.ledger.interface.js';
import { OutOfStockError } from './domain/out-of-stock.error.js';
import { type IStockCause, type IStockItem, mergeStockItems } from './domain/stock-movement.js';

/**
 * The only way to change stock. Always inside the caller's transaction: if anything fails there, nothing moved.
 * The caller makes sure it takes and gives back once, by locking its own record (checkout, order, hold, return).
 */
@Injectable()
export class StockFacade {
  constructor(
    private readonly products: ProductsFacade,
    @Inject(STOCK_LEDGER) private readonly ledger: IStockLedger,
  ) {}

  /** Takes all of it or throws `OutOfStockError`; let that error roll the transaction back. */
  async take(items: readonly IStockItem[], cause: IStockCause, transaction: ITransaction): Promise<void> {
    for (const { productId, quantity } of mergeStockItems(items))
      await this.move({ productId, quantityChange: -quantity }, cause, transaction);
  }

  async giveBack(items: readonly IStockItem[], cause: IStockCause, transaction: ITransaction): Promise<void> {
    for (const { productId, quantity } of mergeStockItems(items))
      await this.move({ productId, quantityChange: quantity }, cause, transaction);
  }

  /** Adds to the number sold that the shop shows and sorts by. */
  async recordSold(items: readonly IStockItem[], transaction: ITransaction): Promise<void> {
    for (const { productId, quantity } of mergeStockItems(items))
      await this.products.changeStock({ productId, sold: quantity }, transaction);
  }

  /** A cancelled order was no sale. */
  async undoSold(items: readonly IStockItem[], transaction: ITransaction): Promise<void> {
    for (const { productId, quantity } of mergeStockItems(items))
      await this.products.changeStock({ productId, sold: -quantity }, transaction);
  }

  private async move(
    { productId, quantityChange }: { readonly productId: number; readonly quantityChange: number },
    cause: IStockCause,
    transaction: ITransaction,
  ): Promise<void> {
    const stockAfter = await this.products.changeStock({ productId, stock: quantityChange }, transaction);
    if (stockAfter === null) throw new OutOfStockError(productId);
    await this.ledger.record({ productId, quantityChange, stockAfter, cause }, transaction);
  }
}
