import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { CatalogLock } from './catalog.lock.js';
import type {
  CreateConditionTypeDto,
  ListedConditionTypeDto,
  UpdateConditionTypeDto,
} from '../dto/condition-type.dto.js';
import { ConditionTypeModel } from '../models/condition-type.model.js';
import { BUILT_IN_TYPES, type IConditionType } from '../policies/condition-type.js';
import { ProductConditionsRegistry } from './product-conditions.registry.js';

const RULES = ['uniqueUnit', 'requiresMissingAccessories', 'requiresDefects'] as const;
const systemType = (message: string) => new ConflictError(message, { reason: 'SYSTEM_CONDITION' });

const toType = (row: ConditionTypeModel): IConditionType => ({
  key: row.key,
  nameVi: row.nameVi,
  nameEn: row.nameEn,
  descriptionVi: row.descriptionVi,
  descriptionEn: row.descriptionEn,
  skuSuffix: row.skuSuffix,
  sortOrder: row.sortOrder,
  isActive: row.isActive,
  isSystem: row.isSystem,
  uniqueUnit: row.uniqueUnit,
  requiresMissingAccessories: row.requiresMissingAccessories,
  requiresDefects: row.requiresDefects,
});

@Injectable()
export class ConditionTypesService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly catalogLock: CatalogLock,
    private readonly registry: ProductConditionsRegistry,
  ) {}

  /** In display order, retired ones included: products keep theirs. The built-in ones are there from the start. */
  async list(transaction?: ITransaction): Promise<IConditionType[]> {
    const rows = await ConditionTypeModel.findAll({
      order: [['id', 'ASC']],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    const types = rows.map(toType);
    const untouched = BUILT_IN_TYPES.filter(({ key }) => !types.some((type) => type.key === key));
    return [...untouched, ...types].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async listForAdmin(): Promise<ListedConditionTypeDto[]> {
    const [types, counts] = await Promise.all([this.list(), this.registry.products.countByType()]);
    return types.map((type) => ({ ...type, productCount: counts.get(type.key) ?? 0 }));
  }

  create({ key, ...values }: CreateConditionTypeDto, createdByUserId: number): Promise<IConditionType> {
    return this.change(async (types, transaction) => {
      if (types.some((type) => type.key === key))
        throw new ConflictError('Another condition has this key.', { reason: 'CONDITION_EXISTS' });
      const row = await ConditionTypeModel.create(
        {
          skuSuffix: key.replaceAll('-', '').slice(0, 4).toUpperCase(),
          sortOrder: Math.max(...types.map(({ sortOrder }) => sortOrder)) + 10,
          isActive: true,
          uniqueUnit: false,
          requiresMissingAccessories: false,
          requiresDefects: false,
          ...values,
          key,
          isSystem: false,
          createdByUserId,
        },
        { transaction: toSequelizeTransaction(transaction) },
      );
      return toType(row);
    });
  }

  update(key: string, values: UpdateConditionTypeDto): Promise<IConditionType> {
    return this.change(async (types, transaction) => {
      const type = types.find((item) => item.key === key);
      if (!type) throw new NotFoundError('The condition was not found.');
      if (type.isSystem && RULES.some((rule) => values[rule] !== undefined && values[rule] !== type[rule]))
        throw systemType('The rules of a built-in condition do not change.');
      if (key === 'new' && values.isActive === false) throw systemType('"New" is always in use.');
      const inTransaction = { transaction: toSequelizeTransaction(transaction) };
      const [row] = await ConditionTypeModel.findOrCreate({ where: { key }, defaults: { ...type }, ...inTransaction });
      return toType(await row.update(values, inTransaction));
    });
  }

  /** Only what no product has; otherwise it is retired. */
  remove(key: string): Promise<void> {
    return this.change(async (types, transaction) => {
      const type = types.find((item) => item.key === key);
      if (!type) throw new NotFoundError('The condition was not found.');
      if (type.isSystem) throw systemType('A built-in condition stays.');
      if ((await this.registry.products.countByType(transaction)).has(key))
        throw new ConflictError('Products have this condition: retire it instead.', { reason: 'CONDITION_IN_USE' });
      await ConditionTypeModel.destroy({ where: { key }, transaction: toSequelizeTransaction(transaction) });
    });
  }

  private change<T>(work: (types: readonly IConditionType[], transaction: ITransaction) => Promise<T>): Promise<T> {
    return this.unitOfWork.run(async (transaction) => {
      await this.catalogLock.take(transaction);
      return work(await this.list(transaction), transaction);
    });
  }
}
