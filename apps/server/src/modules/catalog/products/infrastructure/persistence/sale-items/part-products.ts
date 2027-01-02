import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Op, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { productSlug } from '#common/domain/product-slug.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { type IProductRecords, PRODUCT_RECORDS } from '../../../application/products/product-records.interface.js';
import { otherNamesOf } from '../../../domain/search/search-query.policy.js';
import {
  type IOwnModel,
  type IPartProduct,
  type IStoredPartProduct,
  PartProductsFacade,
} from '../../../part-products.facade.js';
import { ProductImageModel } from '../products/product-image.model.js';
import { ProductModel } from '../products/product.model.js';

const KIND = 'part';
/** Where the pages and the cart name a brand: a part is of no brand, it fits models of some. */
const BRAND_NAME = 'Đồ lẻ';
/** What a part never has. */
const FACTS_OF_PARTS = {
  kind: KIND,
  brandName: BRAND_NAME,
  assemblyState: 'unassembled',
  inventoryStatus: 'available',
  conditionNodeIds: [],
  includedAccessories: [],
  missingAccessories: [],
  importPriceVnd: 0,
  catalogReviewRequired: false,
  listPriceVerified: true,
  isFeatured: false,
  // No buyback, trade or pawn is priced by it.
  serviceReferenceEnabled: false,
  publicationRequiresIntake: false,
  salesChannel: 'web',
};

const inside = (transaction: ITransaction | undefined): { readonly transaction: Transaction | null } => ({
  transaction: transaction ? toSequelizeTransaction(transaction) : null,
});

const toRow = ({ description, listPriceVnd, isNew, isListed, sku, name, imageUrl, ...product }: IPartProduct) => ({
  ...{ sku, name, imageUrl, description, descriptionVi: description, priceVnd: listPriceVnd },
  dimensions: product.dimensions,
  packaging: product.packaging,
  conditionNote: product.conditionNote,
  defects: product.defects,
  condition: isNew ? 'new' : 'preowned',
  itemTypeKey: isNew ? 'new' : 'preowned',
  isArchived: !isListed,
  listingStatus: isListed ? 'published' : 'hidden',
});

const toStored = (row: ProductModel, images: readonly string[]): IStoredPartProduct => ({
  id: row.id as number,
  slug: row.slug,
  sku: row.sku,
  name: row.name,
  description: row.description,
  imageUrl: row.imageUrl,
  images,
  listPriceVnd: row.priceVnd,
  dimensions: row.dimensions,
  packaging: row.packaging,
  isNew: row.condition === 'new',
  conditionNote: row.conditionNote ?? '',
  defects: row.defects,
  isListed: !row.isArchived,
  stock: row.stock,
  sold: row.sold,
  importPriceVnd: row.importPriceVnd,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class PartProducts extends PartProductsFacade {
  constructor(
    private readonly sequelize: Sequelize,
    @Inject(PRODUCT_RECORDS) private readonly records: IProductRecords,
  ) {
    super();
  }

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'products.product', transaction);
  }

  async add(product: IPartProduct, transaction: ITransaction): Promise<void> {
    const uuid = randomUUID();
    const slug = productSlug(product.name);
    const isTaken = (await ProductModel.count({ where: { slug }, ...inside(transaction) })) > 0;
    await ProductModel.create(
      {
        ...FACTS_OF_PARTS,
        ...toRow(product),
        id: product.id,
        uuid,
        slug: isTaken ? `${slug}-${uuid.slice(0, 6)}` : slug,
        productionDate: new Date(),
      },
      inside(transaction),
    );
    await this.saveImages(product, transaction);
  }

  async save(product: IPartProduct, transaction: ITransaction): Promise<void> {
    await ProductModel.update(toRow(product), { where: { id: product.id, kind: KIND }, ...inside(transaction) });
    await ProductImageModel.destroy({ where: { productId: product.id }, ...inside(transaction) });
    await this.saveImages(product, transaction);
  }

  async find(ids: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, IStoredPartProduct>> {
    if (ids.length === 0) return new Map();
    const rows = await ProductModel.findAll({
      where: { id: { [Op.in]: [...ids] }, kind: KIND },
      ...inside(transaction),
    });
    return this.withImages(rows, transaction);
  }

  async lock(id: number, transaction: ITransaction): Promise<IStoredPartProduct | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await ProductModel.findOne({
      where: { id, kind: KIND },
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && ((await this.withImages([row], transaction)).get(id) ?? null);
  }

  async findIdBySlug(slug: string): Promise<number | null> {
    const row = await ProductModel.findOne({ attributes: ['id'], where: { slug, kind: KIND } });
    return row ? (row.id as number) : null;
  }

  async isSkuTaken(sku: string, transaction: ITransaction): Promise<boolean> {
    return (await ProductModel.count({ where: { sku }, ...inside(transaction) })) > 0;
  }

  hasHistory(id: number, transaction?: ITransaction): Promise<boolean> {
    return this.records.hasHistory(id, transaction);
  }

  async listOwnModels(): Promise<IOwnModel[]> {
    const rows = await ProductModel.findAll({
      attributes: ['id', 'sku', 'name', 'brandName', 'modelCode', 'scale', 'imageUrl', 'modelFamilyId', 'condition'],
      // Two entries of the same goods were merged into one; the other stays for old orders.
      where: { kind: 'model', partnerId: null, catalogCanonicalId: null },
      order: [
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return rows.map(({ id, sku, name, brandName, modelCode, scale, imageUrl, modelFamilyId, condition }) => ({
      ...{ id: id as number, sku, name, brandName, modelCode, scale, imageUrl, modelFamilyId },
      otherNames: otherNamesOf(name, modelCode),
      isNew: condition === 'new',
    }));
  }

  private async saveImages({ id: productId, images }: IPartProduct, transaction: ITransaction): Promise<void> {
    await ProductImageModel.bulkCreate(
      images.map((url, sortOrder) => ({ productId, url, sortOrder })),
      inside(transaction),
    );
  }

  private async withImages(
    rows: readonly ProductModel[],
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, IStoredPartProduct>> {
    const pictures = await ProductImageModel.findAll({
      where: { productId: { [Op.in]: rows.map(({ id }) => id as number) } },
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
      ...inside(transaction),
    });
    return new Map(
      rows.map((row) => {
        const images = pictures.filter(({ productId }) => productId === row.id).map(({ url }) => url);
        return [row.id as number, toStored(row, images)];
      }),
    );
  }
}
