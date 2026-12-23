import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IStockMovement } from '../../domain/stock-movement.js';

/** Append-only. */
export interface IStockLedger {
  record(movement: IStockMovement, transaction: ITransaction): Promise<void>;
}

export const STOCK_LEDGER = Symbol('STOCK_LEDGER');
