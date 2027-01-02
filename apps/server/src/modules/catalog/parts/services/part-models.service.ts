import { Inject, Injectable } from '@nestjs/common';
import { col, fn, literal, Op, type Transaction, where, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { containsPattern, FOLD_FROM, FOLD_TO, foldSearch } from '#database/folded-search.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ListPartModelsDto, PartModelDto, PartModelPageDto, SavePartModelDto } from '../dto/part-model.dto.js';
import { CompatibleModelModel } from '../models/compatible-model.model.js';
import { type PartAudience, PartSearchRepository } from '../repositories/part-search.repository.js';

const MAX_SUGGESTED = 5;
/** Every name of a model in one text. */
const NAMES = `concat_ws(' ', code, name, name_en, name_zh, aliases::text, brand_name, series, version)`;

const toModel = (row: CompatibleModelModel): PartModelDto => ({
  id: row.id as number,
  code: row.code,
  name: row.name,
  nameEn: row.nameEn,
  nameZh: row.nameZh,
  aliases: row.aliases,
  brandName: row.brandName,
  series: row.series,
  modelVersion: row.modelVersion,
  scale: row.scale,
  imageUrl: row.imageUrl,
  note: row.note,
  isActive: row.isActive,
});

/** Every word is somewhere in the names. */
const matches = (search: string): WhereOptions[] =>
  foldSearch(search)
    .split(' ')
    .filter((word) => word !== '')
    .map((word) =>
      where(fn('translate', fn('lower', literal(NAMES)), FOLD_FROM, FOLD_TO), { [Op.like]: containsPattern(word) }),
    );

/** The models that parts fit. They are entered once and reused, whether the shop sells the model or not. */
@Injectable()
export class PartModelsService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly search: PartSearchRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  /** By name. */
  async list({ page, perPage, q = '', isActive }: ListPartModelsDto): Promise<PartModelPageDto> {
    const [{ rows, count: total }, counts] = await Promise.all([
      CompatibleModelModel.findAndCountAll({
        where: { [Op.and]: [isActive === undefined ? {} : { isActive }, ...matches(q)] },
        order: [
          ['name', 'ASC'],
          ['id', 'ASC'],
        ],
        limit: perPage,
        offset: (page - 1) * perPage,
      }),
      this.search.countByModel('staff'),
    ]);
    const items = rows.map((row) => ({ ...toModel(row), partCount: counts.get(row.id as number) ?? 0 }));
    return { items, page, perPage, total };
  }

  /** Every one, hidden ones too. */
  async listAll(): Promise<PartModelDto[]> {
    return (await CompatibleModelModel.findAll()).map(toModel);
  }

  /** By id; an unknown one is missing. */
  async byId(ids: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, PartModelDto>> {
    const rows = await CompatibleModelModel.findAll({
      where: { id: { [Op.in]: [...ids] } },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return new Map(rows.map((row) => [row.id as number, toModel(row)]));
  }

  /** Those that are not hidden and have parts for this audience, by name, with the number of these parts. */
  async listUsed(audience: PartAudience, search = ''): Promise<(PartModelDto & { readonly partCount: number })[]> {
    const counts = await this.search.countByModel(audience);
    const rows = await CompatibleModelModel.findAll({
      where: { [Op.and]: [{ isActive: true, id: { [Op.in]: [...counts.keys()] } }, ...matches(search)] },
      order: [['name', 'ASC']],
      ...(search !== '' && { limit: MAX_SUGGESTED }),
    });
    return rows.map((row) => ({ ...toModel(row), partCount: counts.get(row.id as number) ?? 0 }));
  }

  create(model: SavePartModelDto, actorUserId: number): Promise<PartModelDto> {
    return this.sequelize.transaction(async (transaction) => {
      await this.requireNew(model, transaction);
      const row = await CompatibleModelModel.create({ ...model }, { transaction });
      return this.logged('part_model.create', row, actorUserId, transaction);
    });
  }

  update(id: number, model: SavePartModelDto, actorUserId: number): Promise<PartModelDto> {
    return this.sequelize.transaction(async (transaction) => {
      const row = await CompatibleModelModel.findByPk(id, { transaction });
      if (!row) throw new NotFoundError('The model was not found.');
      await this.requireNew(model, transaction, id);
      await row.update({ ...model }, { transaction });
      return this.logged('part_model.update', row, actorUserId, transaction);
    });
  }

  /** A code names one model; so do a name, brand, version and scale together. */
  private async requireNew(model: SavePartModelDto, transaction: Transaction, ownId = 0): Promise<void> {
    // Nobody else saves a model between this check and the write.
    await this.sequelize.query('LOCK TABLE parts.compatible_model IN SHARE ROW EXCLUSIVE MODE', { transaction });
    const { code, name, brandName, modelVersion, scale } = model;
    const others = await CompatibleModelModel.findAll({
      where: {
        id: { [Op.ne]: ownId },
        [Op.or]: [
          where(fn('lower', col('code')), code.toLowerCase()),
          { [Op.and]: [where(fn('lower', col('name')), name.toLowerCase()), { brandName, modelVersion, scale }] },
        ],
      },
      transaction,
    });
    if (others.some((other) => other.code.toLowerCase() === code.toLowerCase()))
      throw new ConflictError('Another model has this code.', { reason: 'PART_MODEL_CODE_TAKEN' });
    if (others.length) throw new ConflictError('This model exists already.', { reason: 'PART_MODEL_EXISTS' });
  }

  private async logged(
    action: string,
    row: CompatibleModelModel,
    actorUserId: number,
    transaction: Transaction,
  ): Promise<PartModelDto> {
    const model = toModel(row);
    const { id: entityId, code, name, isActive } = model;
    await this.auditLog.record(
      { actorUserId, action, entityType: 'part_model', entityId, details: { code, name, isActive } },
      transaction,
    );
    return model;
  }
}
