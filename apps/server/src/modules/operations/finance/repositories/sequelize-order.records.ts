import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IPeriod } from '#common/domain/period.js';
import { containsPattern } from '#database/folded-search.js';
import type { IBookedOrder, IBookedShipment, IOrderRecords } from '../interfaces/order-records.interface.js';

const ORDERS = `
  SELECT sale.id, sale.status, sale.sales_channel AS "salesChannel", sale.recipient_name AS "recipientName",
         sale.subtotal_vnd AS "subtotalVnd", sale.discount_vnd AS "discountVnd",
         sale.shipping_fee_vnd AS "shippingFeeVnd", sale.shipping_discount_vnd AS "shippingDiscountVnd",
         sale.tax_vnd AS "taxVnd", sale.total_vnd AS "totalVnd", sale.created_at AS "createdAt",
         sale.delivered_at AS "deliveredAt",
         (SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', line.id, 'productId', line.product_id, 'productName', line.product_name,
                   'quantity', line.quantity, 'unitPriceVnd', line.unit_price_vnd,
                   'partnerId', line.model_snapshot->'partnerId') ORDER BY line.id), '[]')
            FROM orders.order_item line WHERE line.order_id = sale.id) AS items
    FROM orders."order" sale`;
const IS_FOUND = `sale.created_at >= :startsAt AND sale.created_at < :endsAt
  AND (sale.recipient_name ILIKE :pattern OR sale.id::text = :search)`;

/** Reads, and never writes, the tables of orders and shipping: a search and its count over both an order and its lines. */
@Injectable()
export class SequelizeOrderRecords implements IOrderRecords {
  constructor(private readonly sequelize: Sequelize) {}

  async search(
    { startsAt, endsAt }: IPeriod,
    search: string,
    { page, perPage }: IPageRequest,
  ): Promise<IPage<IBookedOrder>> {
    const replacements = { startsAt, endsAt, search, pattern: containsPattern(search) };
    const [items, [found]] = await Promise.all([
      this.select<IBookedOrder>(
        `${ORDERS} WHERE ${IS_FOUND} ORDER BY sale.created_at DESC, sale.id DESC LIMIT :limit OFFSET :offset`,
        { ...replacements, limit: perPage, offset: (page - 1) * perPage },
      ),
      this.select<{ total: number }>(
        `SELECT count(*)::integer AS total FROM orders."order" sale WHERE ${IS_FOUND}`,
        replacements,
      ),
    ]);
    return { items, page, perPage, total: found?.total ?? 0 };
  }

  async find(orderId: number): Promise<IBookedOrder | null> {
    const [order] = await this.select<IBookedOrder>(`${ORDERS} WHERE sale.id = :orderId`, { orderId });
    return order ?? null;
  }

  listShipments(orderId: number): Promise<IBookedShipment[]> {
    return this.select<IBookedShipment>(
      `SELECT tracking_number AS "trackingNumber", shipping_fee_vnd AS "shippingFeeVnd", status
         FROM shipping.order_shipment WHERE order_id = :orderId ORDER BY id`,
      { orderId },
    );
  }

  private select<T extends object>(query: string, replacements: Record<string, unknown>): Promise<T[]> {
    return this.sequelize.query<T>(query, { replacements, type: QueryTypes.SELECT });
  }
}
