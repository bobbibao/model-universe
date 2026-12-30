import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { AdjustmentReason } from '../../domain/stock-adjustment.policy.js';
import type { StockSource } from '../../domain/stock-import.js';
import type { IStockCause } from '../../domain/stock-movement.js';

export interface IMovementFilter {
  readonly productIds: readonly number[];
  readonly direction?: 'in' | 'out' | undefined;
  readonly after?: Date | undefined;
  readonly before?: Date | undefined;
}

/** One change of the stock with what its record says about it. */
export interface IExplainedMovement {
  readonly id: number;
  readonly productId: number;
  readonly quantityChange: number;
  readonly stockBefore: number;
  readonly stockAfter: number;
  readonly cause: IStockCause['type'];
  readonly causeId: number;
  /** What one of the units cost, on average when they are from several receipts; `null` when nobody knows it. */
  readonly unitCostVnd: number | null;
  /** Of a correction. */
  readonly reason: AdjustmentReason | null;
  /** Of a receipt without a supplier. */
  readonly source: StockSource | null;
  readonly location: string | null;
  readonly note: string | null;
  /** Who received or corrected; `null` when an order, a hold or a return moved the units. */
  readonly actorUserId: number | null;
  readonly createdAt: Date;
}

export interface IMovementReader {
  /** The newest first. */
  list(filter: IMovementFilter, page: IPageRequest): Promise<IPage<IExplainedMovement>>;
  /** Units out of stock for an open checkout or a hold, which nobody ordered yet; a product without any is missing. */
  heldUnits(productIds: readonly number[]): Promise<ReadonlyMap<number, number>>;
}

export const MOVEMENT_READER = Symbol('MOVEMENT_READER');
