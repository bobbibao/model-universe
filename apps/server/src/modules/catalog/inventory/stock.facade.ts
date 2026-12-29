import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { type IUnitReceipt, ProductsFacade } from '../products/index.js';
import {
  type IStockAdjustmentRepository,
  STOCK_ADJUSTMENT_REPOSITORY,
} from './application/ports/stock-adjustment.repository.interface.js';
import {
  type IStockImportRepository,
  STOCK_IMPORT_REPOSITORY,
} from './application/ports/stock-import.repository.interface.js';
import { type IStockLedger, STOCK_LEDGER } from './application/ports/stock.ledger.interface.js';
import { type IAdjustedStock, type ICountedProduct, StockAdjuster } from './application/services/stock.adjuster.js';
import { StockMover } from './application/services/stock.mover.js';
import type { AdjustmentReason, IStockAdjustment } from './domain/stock-adjustment.policy.js';
import { type IStockCause, type IStockItem, type IUnitSource, mergeStockItems } from './domain/stock-movement.js';

/** What somebody counted, and why it differs from the books. */
export interface IStockCount extends ICountedProduct {
  readonly stock: number;
  readonly reason: AdjustmentReason;
  readonly note: string | null;
  readonly adjustedByUserId: number;
}

/**
 * The only way to change stock. Always inside the caller's transaction: if anything fails there, nothing moved.
 * The caller makes sure it takes and gives back once, by locking its own record (checkout, order, hold, return).
 */
@Injectable()
export class StockFacade {
  constructor(
    private readonly products: ProductsFacade,
    private readonly mover: StockMover,
    private readonly adjuster: StockAdjuster,
    @Inject(STOCK_LEDGER) private readonly ledger: IStockLedger,
    @Inject(STOCK_ADJUSTMENT_REPOSITORY) private readonly adjustments: IStockAdjustmentRepository,
    @Inject(STOCK_IMPORT_REPOSITORY) private readonly imports: IStockImportRepository,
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

  /**
   * One unit the shop got from a customer comes in as this product, and its cost is the latest cost. It changes nothing
   * else, so a hidden product stays hidden. The same source again is the same unit; as another product it is refused.
   */
  async takeInUnit(
    { source, ...unit }: IUnitReceipt & { readonly source: IUnitSource },
    transaction: ITransaction,
  ): Promise<void> {
    // The same request sent twice waits here for the first one.
    await this.products.lockSaleItems([unit.productId], transaction);
    const known = await this.ledger.findUnit(source, transaction);
    if (known === unit.productId) return;
    if (known !== null)
      throw new ConflictError('The unit is already in stock as another product.', { reason: 'UNIT_ALREADY_MOVED' });
    await this.products.recordUnitReceipt(unit, transaction);
    await this.mover.move({ productId: unit.productId, quantityChange: 1 }, source, transaction);
  }

  /** The product a unit came in as; `null` when it did not yet. */
  findUnit(source: IUnitSource, transaction: ITransaction): Promise<number | null> {
    return this.ledger.findUnit(source, transaction);
  }

  /** By product, when goods of it last came in; what never came in is missing. */
  lastReceivedAt(transaction: ITransaction): Promise<ReadonlyMap<number, Date>> {
    return this.imports.lastReceivedAt(transaction);
  }

  /** What a count would change, by the rules of `correct`; it changes nothing. */
  async checkCount(count: ICountedProduct & { readonly stock: number }): Promise<IAdjustedStock> {
    const [checked] = await this.adjuster.check([count], { mode: 'set', value: count.stock });
    return checked;
  }

  /** Sets the stock to what was counted, if it is still the expected one. */
  async correct(
    { stock, reason, note, adjustedByUserId, ...item }: IStockCount,
    transaction: ITransaction,
  ): Promise<IAdjustedStock> {
    const correction = { mode: 'set', value: stock } as const;
    const [adjusted] = await this.adjuster.adjust([item], correction, { reason, note, adjustedByUserId }, transaction);
    return adjusted;
  }

  /** The latest corrections of a product by admins, the newest first. */
  listAdjustments(productId: number, limit: number): Promise<IStockAdjustment[]> {
    return this.adjustments.listOf(productId, limit);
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
