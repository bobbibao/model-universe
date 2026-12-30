import { Injectable } from '@nestjs/common';
import { slugify } from '@mu/domain';
import { Op, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { PartConditionDto, SavePartConditionDto } from '../dto/part-condition.dto.js';
import { PartConditionModel } from '../models/part-condition.model.js';

const toCondition = (row: PartConditionModel): PartConditionDto => ({
  id: row.id as number,
  key: row.key,
  name: row.name,
  nameEn: row.nameEn,
  isNew: row.isNew,
  requiresDefect: row.requiresDefect,
  isActive: row.isActive,
});

/** What state parts are sold in. An admin adds to the first six and hides what is no longer used. */
@Injectable()
export class PartConditionsService {
  constructor(private readonly sequelize: Sequelize) {}

  async list(transaction?: ITransaction): Promise<PartConditionDto[]> {
    const rows = await PartConditionModel.findAll({
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return rows.map(toCondition);
  }

  /** Its key is made from its name and stays. */
  create(condition: SavePartConditionDto): Promise<PartConditionDto> {
    return this.write(condition, null, async (others, transaction) => {
      const key = slugify(condition.name).replaceAll('-', '_').slice(0, 40);
      const isTaken = key === '' || others.some((other) => other.key === key);
      return PartConditionModel.create(
        { ...condition, key: isTaken ? `${key}_${others.length + 1}` : key, sortOrder: others.length },
        { transaction },
      );
    });
  }

  update(id: number, condition: SavePartConditionDto): Promise<PartConditionDto> {
    return this.write(condition, id, async (_others, transaction) => {
      const row = await PartConditionModel.findByPk(id, { transaction });
      if (!row) throw new NotFoundError('The condition was not found.');
      return row.update({ ...condition }, { transaction });
    });
  }

  private write(
    { name }: SavePartConditionDto,
    ownId: number | null,
    save: (others: readonly PartConditionModel[], transaction: Transaction) => Promise<PartConditionModel>,
  ): Promise<PartConditionDto> {
    return this.sequelize.transaction(async (transaction) => {
      await this.sequelize.query('LOCK TABLE parts.part_condition IN SHARE ROW EXCLUSIVE MODE', { transaction });
      const others = await PartConditionModel.findAll({ where: { id: { [Op.ne]: ownId ?? 0 } }, transaction });
      if (others.some((other) => other.name.toLowerCase() === name.toLowerCase()))
        throw new ConflictError('Another condition has this name.', { reason: 'PART_CONDITION_NAME_TAKEN' });
      return toCondition(await save(others, transaction));
    });
  }
}
