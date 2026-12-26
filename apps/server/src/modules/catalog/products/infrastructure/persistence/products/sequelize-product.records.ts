import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IProductRecords } from '../../../application/products/ports/product-records.interface.js';

const HISTORY = [
  'inventory.stock_movement WHERE product_id',
  'inventory.stock_import_item WHERE product_id',
  'products.catalog_intake WHERE product_id',
  'orders.order_item WHERE product_id',
  'reservations.reservation WHERE product_id',
  'returns.return_event WHERE product_id',
  'loyalty.loyalty_gift WHERE product_id',
  'loyalty.loyalty_redemption WHERE gift_product_id',
  'engagement.restock_subscription WHERE product_id',
  'trade_in.buyback_request WHERE product_id',
  'trade_in.pawn_contract WHERE product_id',
];

/**
 * Reads, and never writes, the tables of modules that build on products: products cannot ask their facades without a
 * circle.
 */
@Injectable()
export class SequelizeProductRecords implements IProductRecords {
  constructor(private readonly sequelize: Sequelize) {}

  hasHistory(productId: number, transaction?: ITransaction): Promise<boolean> {
    const found = HISTORY.map((records) => `EXISTS (SELECT 1 FROM ${records} = :productId)`);
    return this.isTrue(found.join(' OR '), productId, transaction);
  }

  isHeldByPawn(productId: number, transaction: ITransaction): Promise<boolean> {
    const held = `EXISTS (
      SELECT 1 FROM trade_in.pawn_contract
       WHERE product_id = :productId
         AND (status <> 'disposed' OR governance->'disputed' = 'true'
              OR coalesce(governance->'titleTransfer', 'null') = 'null'))`;
    return this.isTrue(held, productId, transaction);
  }

  private async isTrue(condition: string, productId: number, transaction?: ITransaction): Promise<boolean> {
    const [row] = await this.sequelize.query<{ answer: boolean }>(`SELECT ${condition} AS answer`, {
      replacements: { productId },
      type: QueryTypes.SELECT,
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row?.answer ?? false;
  }
}
