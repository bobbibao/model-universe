import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { INewStockTransfer, IStockTransfer } from '../../../domain/stock/stock-transfer.js';

/** Append-only. */
export interface IStockTransferRepository {
  add(transfer: INewStockTransfer, transaction: ITransaction): Promise<number>;
  findByRequest(userId: number, requestKey: string, transaction: ITransaction): Promise<IStockTransfer | null>;
}

export const STOCK_TRANSFER_REPOSITORY = Symbol('STOCK_TRANSFER_REPOSITORY');
