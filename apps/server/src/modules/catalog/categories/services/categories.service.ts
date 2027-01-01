import { Injectable } from '@nestjs/common';
import { col, fn, Op, type Transaction, where } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type {
  AdminCategoryDto,
  ListedAdminCategoryDto,
  PublicCategoryDto,
  SaveCategoryDto,
} from '../dto/category.dto.js';
import { CategoryModel } from '../models/category.model.js';
import type { IProductCounter } from '../interfaces/product-counter.interface.js';

const toAdminCategory = (row: CategoryModel): AdminCategoryDto => ({
  id: row.id as number,
  name: row.name,
  slug: row.slug,
  createdAt: (row.createdAt as Date).toISOString(),
});

export interface ICategoryLabel {
  readonly id: number;
  readonly name: string;
  readonly slug: string;
}

@Injectable()
export class CategoriesService {
  private productCounter: IProductCounter | undefined;

  constructor(private readonly sequelize: Sequelize) {}

  /** `products` calls this at startup: it knows the categories, not the other way round. */
  countProductsWith(productCounter: IProductCounter): void {
    this.productCounter = productCounter;
  }

  /** The categories of the shop, each with the number of its products that are not archived or set aside. */
  async listPublic(): Promise<PublicCategoryDto[]> {
    const [rows, counts] = await Promise.all([
      CategoryModel.findAll({
        order: [
          ['name', 'ASC'],
          ['id', 'ASC'],
        ],
      }),
      this.countProducts(true),
    ]);
    return rows.map(({ id, name, slug }) => ({
      id: id as number,
      name,
      slug,
      productCount: counts.get(id as number) ?? 0,
    }));
  }

  /** By id, to show or find the category of a product. */
  async byId(transaction?: ITransaction): Promise<ReadonlyMap<number, ICategoryLabel>> {
    const rows = await CategoryModel.findAll({
      attributes: ['id', 'name', 'slug'],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return new Map(rows.map(({ id, name, slug }) => [id as number, { id: id as number, name, slug }]));
  }

  async exists(id: number, transaction: ITransaction): Promise<boolean> {
    return (await CategoryModel.count({ where: { id }, transaction: toSequelizeTransaction(transaction) })) > 0;
  }

  /** Every category with the number of all its products, archived ones included. */
  async listForAdmin(): Promise<ListedAdminCategoryDto[]> {
    const [rows, counts] = await Promise.all([
      CategoryModel.findAll({ order: [['id', 'ASC']] }),
      this.countProducts(false),
    ]);
    return rows.map((row) => ({ ...toAdminCategory(row), productCount: counts.get(row.id as number) ?? 0 }));
  }

  create(category: SaveCategoryDto): Promise<AdminCategoryDto> {
    return this.sequelize.transaction(async (transaction) => {
      await this.requireUnused(category, transaction);
      return toAdminCategory(await CategoryModel.create({ ...category }, { transaction }));
    });
  }

  update(id: number, category: SaveCategoryDto): Promise<AdminCategoryDto> {
    return this.sequelize.transaction(async (transaction) => {
      const row = await CategoryModel.findByPk(id, { transaction });
      if (!row) throw new NotFoundError('The category was not found.');
      await this.requireUnused(category, transaction, id);
      return toAdminCategory(await row.update({ ...category }, { transaction }));
    });
  }

  remove(id: number): Promise<void> {
    return this.sequelize.transaction(async (transaction) => {
      // A product being added to it right now holds a lock on the row, so it is either counted here or refused there.
      const row = await CategoryModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!row) throw new NotFoundError('The category was not found.');
      if ((await this.countProducts(false)).has(id))
        throw new ConflictError('The category still has products.', { reason: 'CATEGORY_IN_USE' });
      await row.destroy({ transaction });
    });
  }

  private countProducts(isOnlyVisible: boolean): Promise<ReadonlyMap<number, number>> {
    if (!this.productCounter) throw new Error('No module counts the products of a category.');
    return this.productCounter.countByCategory({ isOnlyVisible });
  }

  /** Two categories of one name, whatever the case, would look like one in the filters of the shop. */
  private async requireUnused({ name, slug }: SaveCategoryDto, transaction: Transaction, ownId = 0): Promise<void> {
    // Nobody else saves a category between this check and the write.
    await this.sequelize.query('LOCK TABLE categories.category IN SHARE ROW EXCLUSIVE MODE', { transaction });
    const others = await CategoryModel.findAll({
      where: {
        id: { [Op.ne]: ownId },
        [Op.or]: [{ slug }, where(fn('lower', col('name')), fn('lower', name))],
      },
      transaction,
    });
    if (others.some((other) => other.slug === slug))
      throw new ConflictError('Another category has this slug.', { reason: 'CATEGORY_SLUG_TAKEN' });
    if (others.length) throw new ConflictError('Another category has this name.', { reason: 'CATEGORY_NAME_TAKEN' });
  }
}
