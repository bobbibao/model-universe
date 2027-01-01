import { Injectable } from '@nestjs/common';
import { col, fn, Op, type Transaction, where } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { CompetitorDto, SaveCompetitorDto } from '../dto/competitor.dto.js';
import { CompetitorModel } from '../models/competitor.model.js';

const toCompetitor = (row: CompetitorModel): CompetitorDto => ({
  id: row.id as number,
  name: row.name,
  website: row.website,
  notes: row.notes,
  isActive: row.isActive,
});

@Injectable()
export class CompetitorsService {
  constructor(private readonly sequelize: Sequelize) {}

  async list(): Promise<CompetitorDto[]> {
    const rows = await CompetitorModel.findAll({
      order: [
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return rows.map(toCompetitor);
  }

  async find(id: number): Promise<CompetitorDto | null> {
    const row = await CompetitorModel.findByPk(id);
    return row && toCompetitor(row);
  }

  /** By name in lower case, the way files and collectors name them. */
  async listByName(transaction: Transaction | null = null): Promise<ReadonlyMap<string, CompetitorDto>> {
    const rows = await CompetitorModel.findAll({ transaction });
    return new Map(rows.map((row) => [row.name.toLowerCase(), toCompetitor(row)]));
  }

  create(competitor: SaveCompetitorDto): Promise<CompetitorDto> {
    return this.sequelize.transaction(async (transaction) => {
      await this.requireUnusedName(competitor.name, transaction);
      return toCompetitor(await CompetitorModel.create({ ...competitor }, { transaction }));
    });
  }

  update(id: number, competitor: SaveCompetitorDto): Promise<CompetitorDto> {
    return this.sequelize.transaction(async (transaction) => {
      await this.requireUnusedName(competitor.name, transaction, id);
      const row = await CompetitorModel.findByPk(id, { transaction });
      if (!row) throw new NotFoundError('The competitor was not found.');
      return toCompetitor(await row.update({ ...competitor }, { transaction }));
    });
  }

  /** Its prices and campaigns are only market data and go with it. */
  async remove(id: number): Promise<void> {
    if (!(await CompetitorModel.destroy({ where: { id } }))) throw new NotFoundError('The competitor was not found.');
  }

  private async requireUnusedName(name: string, transaction: Transaction, ownId = 0): Promise<void> {
    // Nobody else saves a competitor between this check and the write.
    await this.sequelize.query('LOCK TABLE market.market_competitor IN SHARE ROW EXCLUSIVE MODE', { transaction });
    const other = await CompetitorModel.findOne({
      where: { id: { [Op.ne]: ownId }, [Op.and]: [where(fn('lower', col('name')), fn('lower', name))] },
      transaction,
    });
    if (other) throw new ConflictError('This competitor is on the list already.', { reason: 'COMPETITOR_NAME_TAKEN' });
  }
}
