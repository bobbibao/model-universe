import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { PoliciesFacade } from '../../../../../operations/policies/index.js';
import type { IShopRecords, IVoucherPolicyRecord } from '../../../application/coupons/shop-records.interface.js';

interface IPriceApproval {
  readonly id: number;
  readonly isListPriceVerified: boolean;
  readonly approvedPriceVnd: number | null;
}

/**
 * Reads, and never writes, the tables of products, inventory and pricing: one query joins them for every product of a
 * sale, where their facades would answer product by product.
 */
@Injectable()
export class ShopRecords implements IShopRecords {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly policies: PoliciesFacade,
  ) {}

  findVoucherPolicy(transaction?: ITransaction): Promise<IVoucherPolicyRecord | null> {
    return this.policies.findLatest('voucher', transaction);
  }

  async findPriceApprovals(productIds: readonly number[], transaction?: ITransaction) {
    if (!productIds.length) return new Map<number, IPriceApproval>();
    const rows = await this.select<IPriceApproval>(
      `SELECT product.id, product.list_price_verified AS "isListPriceVerified",
              approval.list_price_vnd AS "approvedPriceVnd"
         FROM products.product
         LEFT JOIN pricing.product_price_approval approval
           ON approval.product_id = product.id AND approval.status = 'APPROVED'
        WHERE product.id IN (:productIds)
        ORDER BY approval.version`,
      { productIds: [...productIds] },
      transaction,
    );
    return new Map(rows.map((row) => [row.id, row]));
  }

  async findStockedGoods(): Promise<ReadonlyMap<number, Date>> {
    const rows = await this.select<{ id: number; stockedAt: Date }>(
      `SELECT product.id, COALESCE(receipt.last_at, product.production_date, product.created_at) AS "stockedAt"
         FROM products.product
         LEFT JOIN (SELECT product_id, max(created_at) AS last_at FROM inventory.stock_import_item GROUP BY product_id)
           receipt ON receipt.product_id = product.id
        WHERE product.kind = 'model' AND product.partner_id IS NULL AND product.stock > 0 AND NOT product.is_archived
          AND product.inventory_status = 'available' AND product.listing_status = 'published'
          AND product.catalog_canonical_id IS NULL
        ORDER BY product.id`,
      {},
    );
    return new Map(rows.map(({ id, stockedAt }) => [id, stockedAt]));
  }

  private select<T extends object>(
    query: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<T[]> {
    return this.sequelize.query<T>(query, {
      replacements,
      type: QueryTypes.SELECT,
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
  }
}
