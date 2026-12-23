import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ICostProfileRepository,
  INewCostProfile,
} from '../../application/ports/cost-profile.repository.interface.js';
import type { ICostProfileRecord } from '../../domain/unit-cost.js';
import { ProductCostProfileModel } from './product-cost-profile.model.js';

const toRecord = (row: ProductCostProfileModel): ICostProfileRecord => ({
  id: row.id as number,
  productId: row.productId,
  version: row.version,
  status: row.status,
  buyInVnd: row.buyInVnd,
  repairVnd: row.repairVnd,
  packagingVnd: row.packagingVnd,
  handlingVnd: row.handlingVnd,
  shippingSubsidyVnd: row.shippingSubsidyVnd,
  fixedFeeVnd: row.fixedFeeVnd,
  expectedReturnVnd: row.expectedReturnVnd,
  reason: row.reason,
  proposedByUserId: row.proposedByUserId,
  approvedByUserId: row.approvedByUserId,
  approvedAt: row.approvedAt,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizeCostProfileRepository implements ICostProfileRepository {
  async add(
    { productId, costs, reason, proposedByUserId }: INewCostProfile,
    transaction: ITransaction,
  ): Promise<ICostProfileRecord> {
    const inTransaction = { transaction: toSequelizeTransaction(transaction) };
    const latest = await ProductCostProfileModel.max<number | null, ProductCostProfileModel>('version', {
      where: { productId },
      ...inTransaction,
    });
    const row = await ProductCostProfileModel.create(
      { ...costs, productId, version: (latest ?? 0) + 1, status: 'DRAFT', reason, proposedByUserId },
      inTransaction,
    );
    return toRecord(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<ICostProfileRecord | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await ProductCostProfileModel.findByPk(id, {
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toRecord(row);
  }

  async approve(
    { id, productId }: Pick<ICostProfileRecord, 'id' | 'productId'>,
    userId: number,
    transaction: ITransaction,
  ): Promise<ICostProfileRecord> {
    const now = new Date();
    await ProductCostProfileModel.update(
      { status: 'RETIRED', retiredByUserId: userId, retiredAt: now },
      { where: { productId, status: 'APPROVED' }, transaction: toSequelizeTransaction(transaction) },
    );
    return this.change(id, { status: 'APPROVED', approvedByUserId: userId, approvedAt: now }, transaction);
  }

  retire(id: number, userId: number, transaction: ITransaction): Promise<ICostProfileRecord> {
    return this.change(id, { status: 'RETIRED', retiredByUserId: userId, retiredAt: new Date() }, transaction);
  }

  async listLatest(
    productIds: readonly number[],
    limit: number,
  ): Promise<ReadonlyMap<number, readonly ICostProfileRecord[]>> {
    const rows = await ProductCostProfileModel.findAll({
      where: { productId: { [Op.in]: [...productIds] } },
      order: [
        ['version', 'DESC'],
        ['id', 'DESC'],
      ],
    });
    return new Map(
      productIds.map((productId) => [
        productId,
        rows
          .filter((row) => row.productId === productId)
          .slice(0, limit)
          .map(toRecord),
      ]),
    );
  }

  async productsWithDraft(): Promise<number[]> {
    const rows = await ProductCostProfileModel.findAll({
      attributes: ['productId'],
      where: { status: 'DRAFT' },
      group: ['productId'],
    });
    return rows.map(({ productId }) => productId);
  }

  private async change(id: number, values: object, transaction: ITransaction): Promise<ICostProfileRecord> {
    const [, [row]] = await ProductCostProfileModel.update(values, {
      where: { id },
      returning: true,
      transaction: toSequelizeTransaction(transaction),
    });
    if (!row) throw new Error(`The costs ${id} are gone.`);
    return toRecord(row);
  }
}
