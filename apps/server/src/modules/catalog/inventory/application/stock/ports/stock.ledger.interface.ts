import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IStockMovement, IUnitSource } from '../../../domain/stock/stock-movement.js';

/** Append-only. */
export interface IStockLedger {
  /** `ConflictError` when a unit moves again for the same request. */
  record(movement: IStockMovement, transaction: ITransaction): Promise<void>;
  /** The product a unit came in as; `null` when it did not yet. */
  findUnit(source: IUnitSource, transaction: ITransaction): Promise<number | null>;
}

export const STOCK_LEDGER = Symbol('STOCK_LEDGER');
