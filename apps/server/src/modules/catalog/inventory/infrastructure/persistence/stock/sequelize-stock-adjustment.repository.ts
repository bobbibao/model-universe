import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IStockAdjustmentRepository } from '../../../application/stock/ports/stock-adjustment.repository.interface.js';
import type { INewStockAdjustment, IStockAdjustment } from '../../../domain/stock/stock-adjustment.policy.js';
import { StockAdjustmentModel } from './stock-adjustment.model.js';

const toAdjustment = (row: StockAdjustmentModel): IStockAdjustment => ({
  id: row.id as number,
  productId: row.productId,
  stockBefore: row.stockBefore,
  stockAfter: row.stockAfter,
  reason: row.reason,
  note: row.note,
  adjustedByUserId: row.adjustedByUserId,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizeStockAdjustmentRepository implements IStockAdjustmentRepository {
  async add(adjustment: INewStockAdjustment, transaction: ITransaction): Promise<IStockAdjustment> {
    return toAdjustment(
      await StockAdjustmentModel.create({ ...adjustment }, { transaction: toSequelizeTransaction(transaction) }),
    );
  }

  async listOf(productId: number, limit: number): Promise<IStockAdjustment[]> {
    const rows = await StockAdjustmentModel.findAll({ where: { productId }, order: [['id', 'DESC']], limit });
    return rows.map(toAdjustment);
  }
}
