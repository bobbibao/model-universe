import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IStockTransferRepository } from '../../../application/stock/ports/stock-transfer.repository.interface.js';
import type { INewStockTransfer, IStockTransfer } from '../../../domain/stock/stock-transfer.js';
import { StockTransferModel } from './stock-transfer.model.js';

@Injectable()
export class SequelizeStockTransferRepository implements IStockTransferRepository {
  async add(transfer: INewStockTransfer, transaction: ITransaction): Promise<number> {
    const row = await StockTransferModel.create({ ...transfer }, { transaction: toSequelizeTransaction(transaction) });
    return row.id as number;
  }

  async findByRequest(userId: number, requestKey: string, transaction: ITransaction): Promise<IStockTransfer | null> {
    const row = await StockTransferModel.findOne({
      where: { transferredByUserId: userId, requestKey },
      transaction: toSequelizeTransaction(transaction),
    });
    if (!row) return null;
    const { fromProductId, toProductId, quantity, reason } = row;
    return { fromProductId, toProductId, quantity, reason };
  }
}
