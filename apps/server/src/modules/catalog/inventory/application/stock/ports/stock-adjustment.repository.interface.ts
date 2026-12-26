import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { INewStockAdjustment, IStockAdjustment } from '../../../domain/stock/stock-adjustment.policy.js';

/** Append-only. */
export interface IStockAdjustmentRepository {
  add(adjustment: INewStockAdjustment, transaction: ITransaction): Promise<IStockAdjustment>;
  /** The newest first. */
  listOf(productId: number, limit: number): Promise<IStockAdjustment[]>;
}

export const STOCK_ADJUSTMENT_REPOSITORY = Symbol('STOCK_ADJUSTMENT_REPOSITORY');
