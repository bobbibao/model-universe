import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ForeignKeyConstraintError, Op, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { productSlug } from '#common/domain/product-slug.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IProductRepository } from '../../../application/products/product.repository.interface.js';
import { itemTypeOf } from '../../../domain/products/item-type.policy.js';
import { Product } from '../../../domain/products/product.entity.js';
import type { IModelIdentity, IProductSheet } from '../../../domain/products/product-sheet.js';
import { ProductImageModel } from './product-image.model.js';
import { ProductModel } from './product.model.js';

export const toProduct = (row: ProductModel, images: readonly string[]): Product =>
  Product.restore({
    id: row.id as number,
    partnerId: row.partnerId,
    sku: row.sku,
    name: row.name,
    brandName: row.brandName,
    modelCode: row.modelCode,
    modelKind: row.modelKind,
    scale: row.scale,
    description: row.description,
    descriptionEn: row.descriptionEn,
    descriptionVi: row.descriptionVi,
    categoryId: row.categoryId,
    supplierId: row.supplierId,
    weight: row.weight,
    dimensions: row.dimensions,
    packaging: row.packaging,
    assemblyState: row.assemblyState,
    boxCondition: row.boxCondition,
    conditionNote: row.conditionNote,
    conditionPercent: row.conditionPercent,
    includedAccessories: row.includedAccessories,
    missingAccessories: row.missingAccessories,
    defects: row.defects,
    imageUrl: row.imageUrl,
    images,
    receivedAt: row.productionDate ?? (row.createdAt as Date),
    inventoryStatus: row.inventoryStatus,
    isServiceReference: row.serviceReferenceEnabled,
    isFeatured: row.isFeatured,
    modelFamilyId: row.modelFamilyId,
    itemType: itemTypeOf(row),
    conditionNodeIds: row.conditionNodeIds,
    combinationKey: row.combinationKey,
    needsReview: row.catalogReviewRequired,
    sellingPriceVnd: row.pricingReferenceMemberVnd,
    listPriceVnd: row.priceVnd,
    buybackPriceVnd: row.buybackPriceVnd,
    sellingPriceApprovedAt: row.targetPriceApprovedAt,
    sellingPriceApprovedByUserId: row.targetPriceApprovedByUserId,
    importPriceVnd: row.importPriceVnd,
    stock: row.stock,
    listingStatus: row.listingStatus,
    isArchived: row.isArchived,
    requiresIntake: row.publicationRequiresIntake,
    isMerged: row.catalogCanonicalId !== null,
    salesChannel: row.salesChannel,
    ownershipVerifiedAt: row.ownershipVerifiedAt,
    ownershipReference: row.ownershipReference,
    updatedAt: row.updatedAt as Date,
  });

/** Without the stock and the cost, which `inventory` writes. */
const toRow = ({ props, identity }: Product) => ({
  ...identity,
  id: props.id,
  partnerId: props.partnerId,
  sku: props.sku,
  assemblyState: props.assemblyState,
  boxCondition: props.boxCondition,
  conditionNote: props.conditionNote,
  conditionPercent: props.conditionPercent,
  includedAccessories: props.includedAccessories,
  missingAccessories: props.missingAccessories,
  defects: props.defects,
  imageUrl: props.imageUrl,
  productionDate: props.receivedAt,
  inventoryStatus: props.inventoryStatus,
  serviceReferenceEnabled: props.isServiceReference,
  isFeatured: props.isFeatured,
  // A product without a place in the catalog keeps the condition it was sold in.
  ...(props.modelFamilyId !== null && {
    modelFamilyId: props.modelFamilyId,
    itemTypeKey: props.itemType,
    condition: props.itemType,
  }),
  conditionNodeIds: props.conditionNodeIds,
  combinationKey: props.combinationKey,
  catalogReviewRequired: props.needsReview,
  pricingReferenceMemberVnd: props.sellingPriceVnd,
  priceVnd: props.listPriceVnd,
  buybackPriceVnd: props.buybackPriceVnd,
  ...(props.sellingPriceVnd !== null && { listPriceVerified: true }),
  targetPriceApprovedAt: props.sellingPriceApprovedAt,
  targetPriceApprovedByUserId: props.sellingPriceApprovedByUserId,
  listingStatus: props.listingStatus,
  isArchived: props.isArchived,
  publicationRequiresIntake: props.requiresIntake,
  salesChannel: props.salesChannel,
  ownershipVerifiedAt: props.ownershipVerifiedAt,
  ownershipReference: props.ownershipReference,
});

/** The database knows the categories and suppliers; neither is a rule of a product. */
const requireReferences = async (write: () => Promise<unknown>): Promise<void> => {
  try {
    await write();
  } catch (error) {
    if (error instanceof ForeignKeyConstraintError)
      throw new InvalidRequestError('Choose an existing category and supplier.', { reason: 'REFERENCE_UNKNOWN' });
    throw error;
  }
};

@Injectable()
export class ProductRepository implements IProductRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'products.product', transaction);
  }

  async add(product: Product, transaction: ITransaction): Promise<void> {
    const inTransaction = toSequelizeTransaction(transaction);
    const uuid = randomUUID();
    const slug = productSlug(product.props.name);
    const isTaken = (await ProductModel.count({ where: { slug }, transaction: inTransaction })) > 0;
    await requireReferences(() =>
      ProductModel.create(
        {
          ...toRow(product),
          importPriceVnd: product.props.importPriceVnd,
          uuid,
          slug: isTaken ? `${slug}-${uuid.slice(0, 6)}` : slug,
        },
        { transaction: inTransaction },
      ),
    );
    await this.saveImages(product, inTransaction);
  }

  async find(id: number): Promise<Product | null> {
    const row = await ProductModel.findOne({ where: { id, kind: 'model' } });
    return row && toProduct(row, (await this.imagesOf([id])).get(id) ?? []);
  }

  async lock(ids: readonly number[], transaction: ITransaction): Promise<Product[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const rows = await ProductModel.findAll({
      where: { id: { [Op.in]: [...ids] }, kind: 'model' },
      order: [['id', 'ASC']],
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    const images = await this.imagesOf(ids, inTransaction);
    return rows.map((row) => toProduct(row, images.get(row.id as number) ?? []));
  }

  async save(product: Product, transaction: ITransaction): Promise<void> {
    const inTransaction = toSequelizeTransaction(transaction);
    const { id, ...row } = toRow(product);
    await requireReferences(() => ProductModel.update(row, { where: { id }, transaction: inTransaction }));
    await ProductImageModel.destroy({ where: { productId: id }, transaction: inTransaction });
    await this.saveImages(product, inTransaction);
  }

  async findIdBySku(sku: string, transaction: ITransaction): Promise<number | null> {
    return this.findId({ sku }, transaction);
  }

  async findIdByCombination(combinationKey: string, transaction: ITransaction): Promise<number | null> {
    return this.findId({ combinationKey }, transaction);
  }

  async saveIdentity(
    modelFamilyId: number,
    identity: IModelIdentity & Partial<Pick<IProductSheet, 'assemblyState'>>,
    transaction: ITransaction,
  ): Promise<void> {
    await ProductModel.update(
      { ...identity },
      { where: { modelFamilyId }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  private async findId(where: { sku: string } | { combinationKey: string }, transaction: ITransaction) {
    const row = await ProductModel.findOne({
      attributes: ['id'],
      where,
      transaction: toSequelizeTransaction(transaction),
    });
    return row ? (row.id as number) : null;
  }

  private async saveImages({ props: { id: productId, images } }: Product, transaction: Transaction): Promise<void> {
    await ProductImageModel.bulkCreate(
      images.map((url, sortOrder) => ({ productId, url, sortOrder })),
      { transaction },
    );
  }

  private async imagesOf(productIds: readonly number[], transaction?: Transaction): Promise<Map<number, string[]>> {
    const rows = await ProductImageModel.findAll({
      where: { productId: { [Op.in]: [...productIds] } },
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction: transaction ?? null,
    });
    const images = new Map<number, string[]>();
    for (const { productId, url } of rows) images.set(productId, [...(images.get(productId) ?? []), url]);
    return images;
  }
}
