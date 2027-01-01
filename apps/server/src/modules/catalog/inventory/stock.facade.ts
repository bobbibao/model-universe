import { saleStockCostMethod } from '@mu/domain';
import { Inject, Injectable } from '@nestjs/common';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { PoliciesFacade } from '../../operations/policies/index.js';
import { type IUnitReceipt, ProductsFacade } from '../products/index.js';
import {
  type IStockAdjustmentRepository,
  STOCK_ADJUSTMENT_REPOSITORY,
} from './application/ports/stock-adjustment.repository.interface.js';
import {
  type IStockImportRepository,
  STOCK_IMPORT_REPOSITORY,
} from './application/ports/stock-import.repository.interface.js';
import { type IStockLotRepository, STOCK_LOT_REPOSITORY } from './application/ports/stock-lot.repository.interface.js';
import { type IStockLedger, STOCK_LEDGER } from './application/ports/stock.ledger.interface.js';
import { type IAdjustedStock, type ICountedProduct, StockAdjuster } from './application/services/stock.adjuster.js';
import { type IStockMovementView, StockHistory } from './application/services/stock.history.js';
import { StockMover } from './application/services/stock.mover.js';
import { type IStockReceipt, StockReceiver } from './application/services/stock.receiver.js';
import type { IMovementFilter } from './application/ports/movement.reader.interface.js';
import type { AdjustmentReason, IStockAdjustment } from './domain/stock-adjustment.policy.js';
import { type ICostOfGoods, knownCostVnd } from './domain/stock-lot.js';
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
    private readonly policies: PoliciesFacade,
    private readonly products: ProductsFacade,
    private readonly mover: StockMover,
    private readonly adjuster: StockAdjuster,
    private readonly receiver: StockReceiver,
    private readonly history: StockHistory,
    @Inject(STOCK_LEDGER) private readonly ledger: IStockLedger,
    @Inject(STOCK_LOT_REPOSITORY) private readonly lots: IStockLotRepository,
    @Inject(STOCK_ADJUSTMENT_REPOSITORY) private readonly adjustments: IStockAdjustmentRepository,
    @Inject(STOCK_IMPORT_REPOSITORY) private readonly imports: IStockImportRepository,
  ) {}

  /** Takes all of it or throws `OutOfStockError`; let that error roll the transaction back. */
  async take(items: readonly IStockItem[], cause: IStockCause, transaction: ITransaction): Promise<void> {
    // Read once for the whole basket, including goods held before the order exists.
    const isSale = cause.type === 'order' || cause.type === 'checkout_session' || cause.type === 'reservation';
    const policy = isSale ? await this.policies.findLatest('stock-cost', transaction) : null;
    const method = isSale ? saleStockCostMethod(policy?.settings.method) : 'FIFO';
    for (const item of mergeStockItems(items)) await this.mover.takeOut(item, cause, transaction, method);
  }

  /** The owner took them: the units go back to what they cost then. A return names its order. */
  async giveBack(
    items: readonly IStockItem[],
    cause: IStockCause,
    transaction: ITransaction,
    owner: IStockCause = cause,
  ): Promise<void> {
    for (const item of mergeStockItems(items)) await this.mover.putBack(item, { cause, owner }, transaction);
  }

  /** Units that left the stock for a hold belong to its order from now on, with their cost. */
  async passOn(from: IStockCause, to: IStockCause, transaction: ITransaction): Promise<void> {
    await this.lots.passOn(await this.lots.listOwned(from, null, transaction), from, to, transaction);
  }

  /** What the goods of each order cost, from the lots originally allocated. */
  costsOfOrders(orderIds: readonly number[], transaction?: ITransaction): Promise<ICostOfGoods[]> {
    return this.lots.costsOfOrders(orderIds, transaction);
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
    await this.mover.coverWithLots([unit.productId], transaction);
    const known = await this.ledger.findUnit(source, transaction);
    if (known === unit.productId) return;
    if (known !== null)
      throw new ConflictError('The unit is already in stock as another product.', { reason: 'UNIT_ALREADY_MOVED' });
    await this.products.recordUnitReceipt(unit, transaction);
    const lot = { quantity: 1, unitCostVnd: knownCostVnd(unit.unitCostVnd), receivedAt: new Date() };
    await this.mover.takeIn(unit.productId, [lot], source, transaction);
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

  /** Goods come in, from a supplier or another source; the same key of the same person is the same receipt. */
  receive(
    receipt: IStockReceipt,
    request: { readonly createdByUserId: number; readonly requestKey: string },
    transaction: ITransaction,
  ): Promise<number> {
    return this.receiver.receive(receipt, request, transaction);
  }

  /** Every change of the stock of these products, the newest first. */
  listMovements(filter: IMovementFilter, page: IPageRequest): Promise<IPage<IStockMovementView>> {
    return this.history.list(filter, page);
  }

  /** Units out of stock for an open checkout or a hold, which nobody ordered yet; a product without any is missing. */
  heldUnits(productIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    return this.history.heldUnits(productIds);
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
