import { Inject, Injectable } from '@nestjs/common';
import { slugify } from '@mu/domain';
import { Op, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ListedPartCategoryDto,
  OrderPartCategoriesDto,
  PartCategoryDto,
  SavePartCategoryDto,
} from '../dto/part-category.dto.js';
import { PartCategoryLinkModel } from '../models/part-category-link.model.js';
import { PartCategoryModel } from '../models/part-category.model.js';
import { assertPlace, pathOf, withBelow } from '../policies/category-tree.policy.js';
import { type PartAudience, PartSearchRepository } from '../repositories/part-search.repository.js';

const toCategory = (row: PartCategoryModel): PartCategoryDto => ({
  id: row.id as number,
  parentId: row.parentId,
  code: row.code,
  name: row.name,
  nameEn: row.nameEn,
  slug: row.slug,
  imageUrl: row.imageUrl,
  description: row.description,
  sortOrder: row.sortOrder,
  isActive: row.isActive,
});

/** The parents before what is below them. */
const inTreeOrder = (categories: readonly PartCategoryDto[], parentId: number | null = null): PartCategoryDto[] =>
  categories
    .filter((category) => category.parentId === parentId)
    .flatMap((category) => [category, ...inTreeOrder(categories, category.id)]);

@Injectable()
export class PartCategoriesService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly search: PartSearchRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  /** Hidden ones included. */
  async list(transaction?: ITransaction): Promise<PartCategoryDto[]> {
    const rows = await PartCategoryModel.findAll({
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return inTreeOrder(rows.map(toCategory));
  }

  /** With the number of parts in each and below it. */
  async listCounted(audience: PartAudience): Promise<ListedPartCategoryDto[]> {
    const [categories, links] = await Promise.all([this.list(), this.search.listCategoryLinks(audience)]);
    return categories.map((category) => {
      const inside = withBelow(categories, [category.id]);
      const parts = links.filter(({ categoryId }) => inside.has(categoryId)).map(({ partId }) => partId);
      return { ...category, partCount: new Set(parts).size };
    });
  }

  create(category: SavePartCategoryDto, actorUserId: number): Promise<PartCategoryDto> {
    return this.write(async (transaction, categories) => {
      assertPlace(categories, null, category);
      this.requireUnused(categories, null, category);
      const siblings = categories.filter(({ parentId }) => parentId === category.parentId);
      const sortOrder = Math.max(-1, ...siblings.map((sibling) => sibling.sortOrder)) + 1;
      const slug = this.freeSlug(categories, category);
      const row = await PartCategoryModel.create({ ...category, slug, sortOrder }, { transaction });
      return this.logged('part_category.create', toCategory(row), actorUserId, transaction);
    });
  }

  /** Its address stays, so that links to it go on working. */
  update(id: number, category: SavePartCategoryDto, actorUserId: number): Promise<PartCategoryDto> {
    return this.write(async (transaction, categories) => {
      const row = await PartCategoryModel.findByPk(id, { transaction });
      if (!row) throw new NotFoundError('The category was not found.');
      assertPlace(categories, id, category);
      this.requireUnused(categories, id, category);
      await row.update({ ...category }, { transaction });
      return this.logged('part_category.update', toCategory(row), actorUserId, transaction);
    });
  }

  reorder({ parentId, categoryIds }: OrderPartCategoriesDto): Promise<void> {
    return this.write(async (transaction, categories) => {
      const siblings = new Set(categories.filter((category) => category.parentId === parentId).map(({ id }) => id));
      const isWhole = new Set(categoryIds).size === siblings.size && categoryIds.length === siblings.size;
      if (!isWhole || categoryIds.some((id) => !siblings.has(id)))
        throw new ConflictError('The categories changed. Reload them before you sort them.', {
          reason: 'CATEGORIES_CHANGED',
        });
      for (const [sortOrder, id] of categoryIds.entries())
        await PartCategoryModel.update({ sortOrder }, { where: { id }, transaction });
    });
  }

  /** Only one that nothing uses; otherwise an admin hides it. */
  remove(id: number, actorUserId: number): Promise<void> {
    return this.write(async (transaction, categories) => {
      // A part that is saved into it right now holds a lock on the row, so it is either counted here or refused there.
      const row = await PartCategoryModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!row) throw new NotFoundError('The category was not found.');
      const isUsed =
        categories.some(({ parentId }) => parentId === id) ||
        (await PartCategoryLinkModel.count({ where: { categoryId: id }, transaction })) > 0;
      if (isUsed)
        throw new ConflictError('The category still has parts or categories. Hide it instead.', {
          reason: 'PART_CATEGORY_IN_USE',
        });
      const category = toCategory(row);
      await row.destroy({ transaction });
      await this.logged('part_category.remove', category, actorUserId, transaction);
    });
  }

  /** The code in the SKU of parts whose main category this is. Locks the categories for the rest of the transaction. */
  async lockGroupCode(categoryIds: readonly number[], transaction: ITransaction): Promise<string> {
    const locked = await PartCategoryModel.findAll({
      attributes: ['id'],
      where: { id: { [Op.in]: [...categoryIds] } },
      transaction: toSequelizeTransaction(transaction),
      lock: toSequelizeTransaction(transaction).LOCK.SHARE,
    });
    const [mainId] = categoryIds;
    const [top] = mainId === undefined ? [] : pathOf(await this.list(transaction), mainId);
    if (!top || locked.length !== categoryIds.length)
      throw new InvalidRequestError('Choose an existing category.', { reason: 'CATEGORY_UNKNOWN' });
    return top.code;
  }

  /** One change of the tree at a time: two moves could make a loop together. */
  private write<T>(
    change: (transaction: Transaction, categories: readonly PartCategoryDto[]) => Promise<T>,
  ): Promise<T> {
    return this.sequelize.transaction(async (transaction) => {
      await this.sequelize.query('LOCK TABLE parts.part_category IN SHARE ROW EXCLUSIVE MODE', { transaction });
      return change(transaction, await this.list(transaction));
    });
  }

  private requireUnused(
    categories: readonly PartCategoryDto[],
    ownId: number | null,
    { parentId, code, name }: SavePartCategoryDto,
  ): void {
    const others = categories.filter(({ id }) => id !== ownId);
    if (others.some((other) => other.code === code))
      throw new ConflictError('Another category has this code.', { reason: 'CATEGORY_CODE_TAKEN' });
    if (others.some((other) => other.parentId === parentId && other.name.toLowerCase() === name.toLowerCase()))
      throw new ConflictError('Another category here has this name.', { reason: 'CATEGORY_NAME_TAKEN' });
  }

  private freeSlug(categories: readonly PartCategoryDto[], { parentId, code, name }: SavePartCategoryDto): string {
    const above = categories.find(({ id }) => id === parentId);
    const candidates = [slugify(name), slugify(`${above?.name ?? ''} ${name}`), slugify(`${name} ${code}`)];
    const isFree = (slug: string): boolean => slug !== '' && !categories.some((category) => category.slug === slug);
    // The last one is free: no other category has this code.
    return candidates.find(isFree) ?? slugify(code);
  }

  private async logged(
    action: string,
    category: PartCategoryDto,
    actorUserId: number,
    transaction: Transaction,
  ): Promise<PartCategoryDto> {
    const { id: entityId, code, name, parentId, isActive } = category;
    await this.auditLog.record(
      { actorUserId, action, entityType: 'part_category', entityId, details: { code, name, parentId, isActive } },
      transaction,
    );
    return category;
  }
}
