import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type {
  IApprovedPolicy,
  ICustomerContact,
  IShopRecords,
} from '../../application/ports/shop-records.interface.js';
import type { ISaleOrder } from '../../domain/pawn-disposal.policy.js';
import { optionally } from './request-queries.js';

type OrderColumns = Pick<
  ISaleOrder,
  'id' | 'status' | 'paymentStatus' | 'subtotalVnd' | 'discountVnd' | 'totalVnd' | 'prepaidVnd' | 'hasOpenReturn'
>;
type TransferRecord = NonNullable<ISaleOrder['receipt']>;

const TRANSFER = `id, amount_vnd AS "amountVnd", external_reference AS "externalReference", created_at AS "createdAt"`;

/**
 * Reads, and never writes, the tables of identity, policies, orders, payments and returns. Their modules are not built
 * yet or do not answer this; each query moves behind the facade of its module when that does.
 */
@Injectable()
export class SequelizeShopRecords implements IShopRecords {
  constructor(private readonly sequelize: Sequelize) {}

  async findCustomer(userId: number): Promise<ICustomerContact | null> {
    const [customer] = await this.select<ICustomerContact>(
      `SELECT id, coalesce(nullif(trim(last_name || ' ' || first_name), ''), email) AS name, email,
              nullif(phone, '') AS phone
         FROM identity."user" WHERE id = :userId`,
      { userId },
    );
    return customer ?? null;
  }

  async findPolicy(name: 'buyback' | 'pawn', transaction: ITransaction): Promise<IApprovedPolicy | null> {
    const [policy] = await this.select<IApprovedPolicy>(
      `SELECT version, settings FROM policies.commerce_policy WHERE name = :name ORDER BY version DESC, id DESC
        LIMIT 1`,
      { name },
      transaction,
    );
    return policy ?? null;
  }

  async lockSaleOrders(orderItemIds: readonly number[], transaction: ITransaction): Promise<void> {
    if (orderItemIds.length === 0) return;
    await this.select(
      `SELECT id FROM orders."order"
        WHERE id IN (SELECT order_id FROM orders.order_item WHERE id IN (:orderItemIds)) ORDER BY id FOR UPDATE`,
      { orderItemIds: [...orderItemIds] },
      transaction,
    );
  }

  async findSaleOrder(orderItemId: number, transaction?: ITransaction): Promise<ISaleOrder | null> {
    const [order] = await this.select<OrderColumns>(
      `SELECT o.id, o.status, o.payment_status AS "paymentStatus", o.subtotal_vnd AS "subtotalVnd",
              o.discount_vnd AS "discountVnd", o.total_vnd AS "totalVnd", o.prepaid_vnd AS "prepaidVnd",
              EXISTS (SELECT 1 FROM returns.return_request r
                       WHERE r.order_id = o.id AND r.status <> 'REJECTED'
                         AND r.resolution_status IS DISTINCT FROM 'resolved') AS "hasOpenReturn"
         FROM orders."order" o JOIN orders.order_item i ON i.order_id = o.id
        WHERE i.id = :orderItemId`,
      { orderItemId },
      transaction,
    );
    if (!order) return null;
    const ofOrder = { orderId: order.id };
    const lines = await this.select<ISaleOrder['lines'][number]>(
      `SELECT id, product_id AS "productId", quantity, unit_price_vnd AS "unitPriceVnd"
         FROM orders.order_item WHERE order_id = :orderId ORDER BY id`,
      ofOrder,
      transaction,
    );
    const [receipt] = await this.select<TransferRecord>(
      `SELECT ${TRANSFER} FROM payments.order_receipt WHERE order_id = :orderId`,
      ofOrder,
      transaction,
    );
    const [prepayment] = await this.select<TransferRecord>(
      `SELECT ${TRANSFER} FROM payments.order_prepayment WHERE order_id = :orderId AND kind = 'receipt'`,
      ofOrder,
      transaction,
    );
    const refunds = await this.select<ISaleOrder['refunds'][number]>(
      `SELECT id, merchandise_vnd AS "merchandiseVnd", line_refunds AS lines
         FROM payments.order_refund WHERE order_id = :orderId ORDER BY id`,
      ofOrder,
      transaction,
    );
    return { ...order, lines, receipt: receipt ?? null, prepayment: prepayment ?? null, refunds };
  }

  async listSales(productId: number): Promise<number[]> {
    const lines = await this.select<{ id: number }>(
      'SELECT id FROM orders.order_item WHERE product_id = :productId ORDER BY id DESC',
      { productId },
    );
    return lines.map(({ id }) => id);
  }

  private select<T extends object>(
    query: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<T[]> {
    return this.sequelize.query<T>(query, { replacements, type: QueryTypes.SELECT, ...optionally(transaction) });
  }
}
