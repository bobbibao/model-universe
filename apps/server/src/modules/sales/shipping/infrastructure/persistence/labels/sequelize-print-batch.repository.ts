import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IPrintBatchRepository } from '../../../application/labels/ports/print-batch.repository.interface.js';
import type { IPrintBatch, NewPrintBatch } from '../../../domain/labels/print-batch.js';
import { ShipmentPrintBatchModel } from './shipment-print-batch.model.js';

@Injectable()
export class SequelizePrintBatchRepository implements IPrintBatchRepository {
  constructor(@InjectModel(ShipmentPrintBatchModel) private readonly batches: typeof ShipmentPrintBatchModel) {}

  async add(batch: NewPrintBatch, transaction: ITransaction): Promise<IPrintBatch> {
    return toBatch(await this.batches.create({ ...batch }, { transaction: toSequelizeTransaction(transaction) }));
  }

  async find(id: number): Promise<IPrintBatch | null> {
    const row = await this.batches.findByPk(id);
    return row && toBatch(row);
  }

  async listLatest(limit: number): Promise<IPrintBatch[]> {
    return (await this.batches.findAll({ order: [['id', 'DESC']], limit })).map(toBatch);
  }
}

const toBatch = (row: ShipmentPrintBatchModel): IPrintBatch => ({
  id: row.id as number,
  createdByUserId: row.createdByUserId,
  shipmentIds: row.shipmentIds,
  size: row.size,
  labelCount: row.labelCount,
  reprintCount: row.reprintCount,
  createdAt: row.createdAt as Date,
});
