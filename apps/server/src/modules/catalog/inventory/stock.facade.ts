import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../products/index.js';
import { StockMover } from './application/services/stock.mover.js';
import { type IStockCause, type IStockItem, mergeStockItems } from './domain/stock-movement.js';

/**
 * The only way to change stock. Always inside the caller's transaction: if anything fails there, nothing moved.
 * The caller makes sure it takes and gives back once, by locking its own record (checkout, order, hold, return).
 */
@Injectable()
export class StockFacade {
  constructor(
    private readonly products: ProductsFacade,
    private readonly mover: StockMover,
  ) {}

  /** Takes all of it or throws `OutOfStockError`; let that error roll the transaction back. */
  async take(items: readonly IStockItem[], cause: IStockCause, transaction: ITransaction): Promise<void> {
    for (const { productId, quantity } of mergeStockItems(items))
      await this.mover.move({ productId, quantityChange: -quantity }, cause, transaction);
  }

  async giveBack(items: readonly IStockItem[], cause: IStockCause, transaction: ITransaction): Promise<void> {
    for (const { productId, quantity } of mergeStockItems(items))
      await this.mover.move({ productId, quantityChange: quantity }, cause, transaction);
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
}
