import { Injectable } from '@nestjs/common';
import { type LOCK, Op, QueryTypes, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ISaleItemRepository, IStockChange } from '../../application/ports/sale-item.repository.interface.js';
import { conditionPath, type IConditionNode, itemTypeOf } from '../../domain/condition-tree.js';
import { isSellable } from '../../domain/listing.policy.js';
import type { ISaleItem } from '../../domain/sale-item.js';
import { ConditionNodeModel } from './condition-node.model.js';
import { ProductModel } from './product.model.js';

const toSaleItem = (row: ProductModel, nodes: ReadonlyMap<number, IConditionNode>): ISaleItem => ({
  id: row.id as number,
  sku: row.sku,
  slug: row.slug,
  name: row.name,
  brandName: row.brandName,
  imageUrl: row.imageUrl,
  scale: row.scale,
  modelCode: row.modelCode,
  descriptionEn: row.descriptionEn,
  descriptionVi: row.descriptionVi,
  partnerId: row.partnerId,
  listingVersion: row.listingVersion,
  dispatchDays: row.dispatchDays,
  listPriceVnd: row.priceVnd,
  sellingPriceVnd: row.pricingReferenceMemberVnd,
  importPriceVnd: row.importPriceVnd,
  stock: row.stock,
  isSellable: isSellable(row),
  isSetAside: row.inventoryStatus !== 'available',
  ownershipVerifiedAt: row.ownershipVerifiedAt,
  packaging: row.packaging,
  condition: row.condition,
  itemType: itemTypeOf(row),
  modelFamilyId: row.modelFamilyId,
  conditionNodeIds: row.conditionNodeIds,
  conditionLabels: row.conditionNodeIds.map((id) => conditionPath(id, nodes)),
  conditionNote: row.conditionNote,
  assemblyState: row.assemblyState,
  boxCondition: row.boxCondition,
  includedAccessories: row.includedAccessories,
  missingAccessories: row.missingAccessories,
  defects: row.defects,
});

@Injectable()
export class SequelizeSaleItemRepository implements ISaleItemRepository {
  constructor(private readonly sequelize: Sequelize) {}

  find(productIds: readonly number[], transaction?: ITransaction): Promise<ISaleItem[]> {
    return this.read(productIds, transaction ? { transaction: toSequelizeTransaction(transaction) } : {});
  }

  lock(productIds: readonly number[], transaction: ITransaction): Promise<ISaleItem[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    return this.read(productIds, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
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
    const nodes = rows.some(({ conditionNodeIds }) => conditionNodeIds.length)
      ? await ConditionNodeModel.findAll({ transaction: options.transaction ?? null })
      : [];
    const nodeById = new Map(nodes.map((node) => [node.id as number, node]));
    return rows.map((row) => toSaleItem(row, nodeById as ReadonlyMap<number, IConditionNode>));
  }
}
