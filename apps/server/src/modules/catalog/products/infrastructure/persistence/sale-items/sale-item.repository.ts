import { Injectable } from '@nestjs/common';
import { type LOCK, Op, QueryTypes, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IProductName,
  ISaleItemRepository,
  IStockChange,
} from '../../../application/sale-items/sale-item.repository.interface.js';
import { type ConditionNodes, ConditionsFacade } from '../../../../conditions/index.js';
import { itemTypeOf } from '../../../domain/products/item-type.policy.js';
import { isSellable } from '../../../domain/products/listing.policy.js';
import type { ISaleItem } from '../../../domain/sale-items/sale-item.js';
import { ProductModel } from '../products/product.model.js';

const toSaleItem = (row: ProductModel, conditionLabels: string[]): ISaleItem => ({
  id: row.id as number,
  kind: row.kind,
  sku: row.sku,
  slug: row.slug,
  name: row.name,
  brandName: row.brandName,
  imageUrl: row.imageUrl,
  scale: row.scale,
  modelCode: row.modelCode,
  categoryId: row.categoryId,
  modelKind: row.modelKind,
  descriptionEn: row.descriptionEn,
  descriptionVi: row.descriptionVi,
  partnerId: row.partnerId,
  listingVersion: row.listingVersion,
  dispatchDays: row.dispatchDays,
  listPriceVnd: row.priceVnd,
  sellingPriceVnd: row.pricingReferenceMemberVnd,
  importPriceVnd: row.importPriceVnd,
  stock: row.stock,
  salesChannel: row.salesChannel,
  rating: row.rating,
  reviewCount: row.reviewCount,
  sold: row.sold,
  isSellable: isSellable(row),
  isSetAside: row.inventoryStatus !== 'available',
  ownershipVerifiedAt: row.ownershipVerifiedAt,
  packaging: row.packaging,
  condition: row.condition,
  itemType: itemTypeOf(row),
  modelFamilyId: row.modelFamilyId,
  conditionNodeIds: row.conditionNodeIds,
  conditionLabels,
  conditionNote: row.conditionNote,
  assemblyState: row.assemblyState,
  boxCondition: row.boxCondition,
  includedAccessories: row.includedAccessories,
  missingAccessories: row.missingAccessories,
  defects: row.defects,
});

@Injectable()
export class SaleItemRepository implements ISaleItemRepository {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly conditions: ConditionsFacade,
  ) {}

  find(productIds: readonly number[], transaction?: ITransaction): Promise<ISaleItem[]> {
    return this.read(productIds, transaction ? { transaction: toSequelizeTransaction(transaction) } : {});
  }

  async listOwnOnSale(): Promise<ISaleItem[]> {
    const rows = await ProductModel.findAll({
      attributes: ['id'],
      where: { kind: 'model', isArchived: false, partnerId: null, stock: { [Op.gt]: 0 } },
    });
    const items = await this.read(
      rows.map(({ id }) => id as number),
      {},
    );
    return items.filter((item) => item.isSellable);
  }

  lock(productIds: readonly number[], transaction: ITransaction): Promise<ISaleItem[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    return this.read(productIds, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
  }

  async findNames(skus: readonly string[], transaction?: ITransaction): Promise<ReadonlyMap<string, IProductName>> {
    if (skus.length === 0) return new Map();
    const rows = await ProductModel.findAll({
      attributes: ['id', 'sku', 'name'],
      where: { sku: [...new Set(skus)] },
      ...(transaction && { transaction: toSequelizeTransaction(transaction) }),
    });
    return new Map(rows.map(({ id, sku, name }) => [sku, { id: id as number, name }]));
  }

  async findMergedInto(productId: number, transaction: ITransaction): Promise<number | null> {
    const row = await ProductModel.findByPk(productId, {
      attributes: ['catalogCanonicalId'],
      transaction: toSequelizeTransaction(transaction),
    });
    return row?.catalogCanonicalId ?? null;
  }

  async changeStock(
    { productId, stock = 0, sold = 0 }: IStockChange,
    transaction: ITransaction,
  ): Promise<number | null> {
    // One statement checks and changes the row, so buyers who arrive together can never take the same unit.
    const [row] = await this.sequelize.query<{ stock: number }>(
      `UPDATE products.product
       SET stock = stock + :stock, sold = GREATEST(0, sold + :sold), updated_at = now()
       WHERE id = :productId AND stock + :stock >= 0
       RETURNING stock`,
      {
        replacements: { productId, stock, sold },
        type: QueryTypes.SELECT,
        transaction: toSequelizeTransaction(transaction),
      },
    );
    return row?.stock ?? null;
  }

  private async read(
    productIds: readonly number[],
    options: { readonly transaction?: Transaction; readonly lock?: LOCK },
  ): Promise<ISaleItem[]> {
    if (!productIds.length) return [];
    const rows = await ProductModel.findAll({
      where: { id: { [Op.in]: [...productIds] } },
      order: [['id', 'ASC']],
      ...options,
    });
    const nodes: ConditionNodes = rows.some(({ conditionNodeIds }) => conditionNodeIds.length)
      ? await this.conditions.nodes(options.transaction)
      : new Map();
    return rows.map((row) => toSaleItem(row, this.conditions.labelsOf(row.conditionNodeIds, nodes)));
  }
}
