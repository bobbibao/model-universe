import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IPackagePlanRepository,
  IStoredPlan,
  NewPlan,
} from '../../../application/packing/ports/package-plan.repository.interface.js';
import type { IPackagePlan } from '../../../domain/packing/package-plan.js';
import { OrderPackagePlanModel } from './order-package-plan.model.js';

@Injectable()
export class SequelizePackagePlanRepository implements IPackagePlanRepository {
  constructor(@InjectModel(OrderPackagePlanModel) private readonly plans: typeof OrderPackagePlanModel) {}

  async list(orderId: number, transaction?: ITransaction): Promise<IStoredPlan[]> {
    const rows = await this.plans.findAll({
      where: { orderId, plan: { [Op.ne]: null } },
      order: [['version', 'DESC']],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return rows.flatMap((row) => toStored(row) ?? []);
  }

  async findPlans(ids: readonly number[]): Promise<ReadonlyMap<number, IPackagePlan>> {
    const rows = await this.plans.findAll({ attributes: ['id', 'plan'], where: { id: [...ids] } });
    return new Map(rows.flatMap(({ id, plan }) => (plan ? [[id as number, plan] as const] : [])));
  }

  async countParcels(orderIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    const rows = await this.plans.findAll({
      attributes: ['orderId', 'plan'],
      where: { orderId: [...orderIds], plan: { [Op.ne]: null } },
      order: [['version', 'ASC']],
    });
    // The newest version comes last and wins.
    return new Map(rows.map(({ orderId, plan }) => [orderId, plan?.parcels.length ?? 0]));
  }

  async add(orderId: number, plan: NewPlan, transaction: ITransaction): Promise<IStoredPlan> {
    const inside = { transaction: toSequelizeTransaction(transaction) };
    const newest = await this.plans.max<number | null, OrderPackagePlanModel>('version', {
      where: { orderId },
      ...inside,
    });
    await this.plans.update({ status: 'SUPERSEDED' }, { where: { orderId }, ...inside });
    const row = await this.plans.create(
      {
        ...plan,
        orderId,
        version: (newest ?? 0) + 1,
        status: 'PROPOSED',
        inputsDigest: createHash('sha256').update(JSON.stringify(plan.plan)).digest('hex'),
      },
      inside,
    );
    const stored = toStored(row);
    if (!stored) throw new Error('The plan was not stored.');
    return stored;
  }
}

const toStored = (row: OrderPackagePlanModel): IStoredPlan | null =>
  row.plan && {
    id: row.id as number,
    version: row.version,
    plan: row.plan,
    alternatives: row.alternatives,
    estimatedProductIds: row.estimatedProductIds,
    chargedFeeVnd: row.chargedFeeVnd,
    createdByUserId: row.createdByUserId,
    note: row.note,
    createdAt: row.createdAt as Date,
  };
