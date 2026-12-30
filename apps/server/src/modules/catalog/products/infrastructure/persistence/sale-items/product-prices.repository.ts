import { Injectable } from '@nestjs/common';
import { literal, Op, QueryTypes, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { containsPattern } from '#database/folded-search.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IPriceSearch,
  IProductPricesRepository,
} from '../../../application/sale-items/product-prices.repository.interface.js';
import type { IPriceCounts, IProductPrices } from '../../../domain/sale-items/product-prices.js';
import { ProductModel } from '../products/product.model.js';

/** `listPriceVnd` of @mu/domain in SQL: S / 0.9, rounded half up. */
const LIST_PRICE_OF_S = 'floor((pricing_reference_member_vnd::bigint * 20 + 9) / 18)';

const CONDITIONS: Readonly<Record<NonNullable<IPriceSearch['only']>, string>> = {
  mismatched: `pricing_reference_member_vnd > 0 AND price_vnd <> ${LIST_PRICE_OF_S}`,
  sellingPriceUnapproved: 'target_price_approved_at IS NULL',
  soldAtSellingPrice: 'NOT list_price_verified',
};

const toPrices = (row: ProductModel): IProductPrices => ({
  id: row.id as number,
  sku: row.sku,
  name: row.name,
  imageUrl: row.imageUrl,
  listPriceVnd: row.priceVnd,
  sellingPriceVnd: row.pricingReferenceMemberVnd,
  buybackPriceVnd: row.buybackPriceVnd,
  importPriceVnd: row.importPriceVnd,
  sellingPriceApprovedAt: row.targetPriceApprovedAt,
  isListPriceVerified: row.listPriceVerified,
});

@Injectable()
export class ProductPricesRepository implements IProductPricesRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async search({ text, only, ids, page, perPage }: IPriceSearch): Promise<IPage<IProductPrices>> {
    const conditions: WhereOptions[] = [{ kind: 'model', partnerId: null, isArchived: false }];
    if (text !== undefined) {
      const contains = { [Op.iLike]: containsPattern(text) };
      conditions.push({ [Op.or]: [{ name: contains }, { sku: contains }] });
    }
    if (only) conditions.push(literal(`(${CONDITIONS[only]})`));
    if (ids) conditions.push({ id: { [Op.in]: [...ids] } });
    const { rows, count } = await ProductModel.findAndCountAll({
      where: { [Op.and]: conditions },
      order: [['id', 'ASC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toPrices), page, perPage, total: count };
  }

  async count(): Promise<IPriceCounts> {
    const columns = Object.entries(CONDITIONS).map(
      ([name, condition]) => `(count(*) FILTER (WHERE ${condition}))::int AS "${name}"`,
    );
    const [counts] = await this.sequelize.query<IPriceCounts>(
      `SELECT count(*)::int AS products, ${columns.join(', ')}
       FROM products.product WHERE kind = 'model' AND partner_id IS NULL AND NOT is_archived`,
      { type: QueryTypes.SELECT },
    );
    if (!counts) throw new Error('The products could not be counted.');
    return counts;
  }

  async lock(productId: number, transaction: ITransaction) {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await ProductModel.findByPk(productId, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
    return row && { ...toPrices(row), partnerId: row.partnerId };
  }

  async saveApproval(
    {
      productId: id,
      approvedByUserId: targetPriceApprovedByUserId,
      approvedAt: targetPriceApprovedAt,
    }: { readonly productId: number; readonly approvedByUserId: number; readonly approvedAt: Date },
    transaction: ITransaction,
  ): Promise<void> {
    await ProductModel.update(
      { targetPriceApprovedAt, targetPriceApprovedByUserId },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }
}
