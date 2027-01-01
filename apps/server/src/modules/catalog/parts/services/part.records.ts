import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { type IStoredPartProduct, PartProductsFacade } from '../../products/index.js';
import { PartCategoryLinkModel } from '../models/part-category-link.model.js';
import { PartCompatibilityModel } from '../models/part-compatibility.model.js';
import { PartModel } from '../models/part.model.js';
import type { IPartSheet } from '../policies/part-sheet.js';

export interface IPartRecord {
  readonly id: number;
  readonly version: number;
  readonly sheet: IPartSheet;
  /** What the shop sells and counts. */
  readonly product: IStoredPartProduct;
  readonly createdByUserId: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const saleOf = ({ salePriceVnd, saleStartsAt, saleEndsAt }: PartModel): IPartSheet['sale'] =>
  salePriceVnd === null || !saleStartsAt || !saleEndsAt
    ? null
    : { priceVnd: salePriceVnd, startsAt: saleStartsAt, endsAt: saleEndsAt };

const defectOf = ({ defectPlace, defectSeverity, defectEffect }: PartModel): IPartSheet['defect'] =>
  defectPlace === null || defectSeverity === null || defectEffect === null
    ? null
    : { place: defectPlace, severity: defectSeverity, effect: defectEffect };

/** Without the fields that the product keeps. */
const toRow = ({ defect, sale, ...sheet }: IPartSheet) => ({
  status: sheet.status,
  categoryId: sheet.categoryId,
  conditionId: sheet.conditionId,
  source: sheet.source,
  sourceNote: sheet.sourceNote,
  warehouseLocation: sheet.warehouseLocation,
  joint: sheet.joint,
  compatibilityNote: sheet.compatibilityNote,
  ...{ defectPlace: defect?.place ?? null, defectSeverity: defect?.severity ?? null },
  defectEffect: defect?.effect ?? null,
  ...{ salePriceVnd: sale?.priceVnd ?? null, saleStartsAt: sale?.startsAt ?? null, saleEndsAt: sale?.endsAt ?? null },
});

/** Reads and writes a part with everything that belongs to it, except its product row. */
@Injectable()
export class PartRecords {
  constructor(private readonly products: PartProductsFacade) {}

  /** In the order of the ids; an unknown one is missing. */
  async find(ids: readonly number[], transaction?: ITransaction): Promise<IPartRecord[]> {
    const inside = { transaction: transaction ? toSequelizeTransaction(transaction) : null };
    const productId = { [Op.in]: [...ids] };
    const products = await this.products.find(ids, transaction);
    const parts = await PartModel.findAll({ where: { productId }, ...inside });
    const links = await PartCategoryLinkModel.findAll({
      where: { productId },
      order: [['categoryId', 'ASC']],
      ...inside,
    });
    const fits = await PartCompatibilityModel.findAll({
      where: { productId },
      order: [
        ['createdAt', 'ASC'],
        ['modelId', 'ASC'],
      ],
      ...inside,
    });
    return ids.flatMap((id) => {
      const part = parts.find((row) => row.productId === id);
      const product = products.get(id);
      if (!part || !product) return [];
      const sheet: IPartSheet = {
        ...{ sku: product.sku, name: product.name, status: part.status, categoryId: part.categoryId },
        extraCategoryIds: links
          .filter((link) => link.productId === id && link.categoryId !== part.categoryId)
          .map(({ categoryId }) => categoryId),
        compatibility: fits
          .filter((fit) => fit.productId === id)
          .map(({ modelId, status, note }) => ({ modelId, status, note })),
        compatibilityNote: part.compatibilityNote,
        ...{ conditionId: part.conditionId, defect: defectOf(part), source: part.source, sourceNote: part.sourceNote },
        ...{ warehouseLocation: part.warehouseLocation, dimensions: product.dimensions, joint: part.joint },
        ...{ packaging: product.packaging, description: product.description },
        ...{ imageUrl: product.imageUrl, images: product.images, listPriceVnd: product.listPriceVnd },
        sale: saleOf(part),
      };
      const { savedVersion: version, createdByUserId } = part;
      const times = { createdAt: part.createdAt as Date, updatedAt: part.updatedAt as Date };
      return [{ id, version, sheet, product, createdByUserId, ...times }];
    });
  }

  /** Locks the product first: the stock and the sheet wait for the same row. */
  async lock(id: number, transaction: ITransaction): Promise<IPartRecord | null> {
    if (!(await this.products.lock(id, transaction))) return null;
    const [record] = await this.find([id], transaction);
    return record ?? null;
  }

  async add(id: number, sheet: IPartSheet, createdByUserId: number, transaction: ITransaction): Promise<void> {
    await PartModel.create(
      { ...toRow(sheet), productId: id, savedVersion: 1, createdByUserId },
      { transaction: toSequelizeTransaction(transaction) },
    );
    await this.saveLists(id, sheet, transaction);
  }

  async save(
    { id, version }: Pick<IPartRecord, 'id' | 'version'>,
    sheet: IPartSheet,
    transaction: ITransaction,
  ): Promise<void> {
    await PartModel.update(
      { ...toRow(sheet), savedVersion: version + 1 },
      { where: { productId: id }, transaction: toSequelizeTransaction(transaction) },
    );
    await this.saveLists(id, sheet, transaction);
  }

  async move(id: number, warehouseLocation: string, transaction: ITransaction): Promise<void> {
    await PartModel.update(
      { warehouseLocation },
      { where: { productId: id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  private async saveLists(
    productId: number,
    { categoryId, extraCategoryIds, compatibility }: IPartSheet,
    transaction: ITransaction,
  ): Promise<void> {
    const inside = { transaction: toSequelizeTransaction(transaction) };
    await PartCategoryLinkModel.destroy({ where: { productId }, ...inside });
    await PartCategoryLinkModel.bulkCreate(
      [categoryId, ...extraCategoryIds].map((id) => ({ productId, categoryId: id })),
      inside,
    );
    await PartCompatibilityModel.destroy({ where: { productId }, ...inside });
    // A millisecond apart, so that they stay in the order somebody gave them.
    const now = Date.now();
    await PartCompatibilityModel.bulkCreate(
      compatibility.map((fit, index) => ({ ...fit, productId, createdAt: new Date(now + index) })),
      inside,
    );
  }
}
