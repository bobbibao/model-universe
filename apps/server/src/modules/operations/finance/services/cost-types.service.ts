import { Injectable } from '@nestjs/common';
import type { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { CostTypeChangeModel } from '../models/cost-type-change.model.js';
import type { CostTypeDto, CreateCostTypeDto, UpdateCostTypeDto } from '../dto/cost-type.dto.js';
import { CostTypeModel } from '../models/cost-type.model.js';

const toCostType = (row: CostTypeModel): CostTypeDto => ({
  id: row.id as number,
  name: row.name,
  category: row.category,
  basis: row.basis,
  unit: row.unit,
  unitCostVnd: Number(row.unitCostVnd),
  isActive: row.isActive,
  version: row.version,
});

@Injectable()
export class CostTypesService {
  constructor(private readonly sequelize: Sequelize) {}

  /** Those in use first, by name; removed ones are left out. */
  async list(): Promise<CostTypeDto[]> {
    const rows = await CostTypeModel.findAll({
      where: { deletedAt: null },
      order: [
        ['isActive', 'DESC'],
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return rows.map(toCostType);
  }

  create(costType: CreateCostTypeDto, actorUserId: number): Promise<CostTypeDto> {
    return this.change(actorUserId, async (transaction) => {
      await this.requireUnusedName(costType.name, transaction);
      return CostTypeModel.create({ ...costType, version: 1 }, { transaction });
    });
  }

  update(id: number, { expectedVersion, ...costType }: UpdateCostTypeDto, actorUserId: number): Promise<CostTypeDto> {
    return this.change(actorUserId, async (transaction) => {
      const row = await this.lock(id, expectedVersion, transaction);
      await this.requireUnusedName(costType.name, transaction, id);
      return row.update({ ...costType, version: row.version + 1 }, { transaction });
    });
  }

  /** Expenses that name it keep what they copied, and its name is free again. */
  async remove(id: number, expectedVersion: number, actorUserId: number): Promise<void> {
    await this.change(actorUserId, async (transaction) => {
      const row = await this.lock(id, expectedVersion, transaction);
      return row.update({ isActive: false, deletedAt: new Date(), version: row.version + 1 }, { transaction });
    });
  }

  private change(
    actorUserId: number,
    work: (transaction: Transaction) => Promise<CostTypeModel>,
  ): Promise<CostTypeDto> {
    return this.sequelize.transaction(async (transaction) => {
      // Nobody else saves a cost type between a check and the write; expenses can still be recorded.
      await this.sequelize.query('LOCK TABLE finance.finance_cost_type IN SHARE ROW EXCLUSIVE MODE', { transaction });
      const row = await work(transaction);
      const saved = toCostType(row);
      await CostTypeChangeModel.create(
        { costTypeId: saved.id, snapshot: { ...saved, isRemoved: Boolean(row.deletedAt) }, actorUserId },
        { transaction },
      );
      return saved;
    });
  }

  private async lock(id: number, expectedVersion: number, transaction: Transaction): Promise<CostTypeModel> {
    const row = await CostTypeModel.findOne({
      where: { id, deletedAt: null },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!row) throw new NotFoundError('The cost type was not found.');
    if (row.version !== expectedVersion)
      throw new ConflictError('The cost type changed. Load it again.', { reason: 'COST_TYPE_CHANGED' });
    return row;
  }

  private async requireUnusedName(name: string, transaction: Transaction, ownId?: number): Promise<void> {
    const other = await CostTypeModel.findOne({ where: { name, deletedAt: null }, transaction });
    if (other && other.id !== ownId)
      throw new ConflictError('Another cost type has this name.', { reason: 'COST_TYPE_NAME_TAKEN' });
  }
}
