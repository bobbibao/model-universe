import { Injectable } from '@nestjs/common';
import { literal, Op, QueryTypes, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { containsPattern, foldedContains } from '#database/folded-search.js';
import { type ICustomerPurchases, IdentityFacade } from '../../../../customers/identity/index.js';
import type {
  IBoughtProduct,
  ICancelledOrder,
  IOrderDetails,
  IOrderReader,
  IOrderSearch,
  IOrderStats,
  IPurchaseFacts,
  IReadOrder,
  OrderTab,
} from '../../application/ports/order.reader.interface.js';
import type { IOrder, IOrderLine } from '../../domain/order.entity.js';
import { OrderModel } from './order.model.js';
import { LINES, PAID_FOR_COURIER, toOrder } from './to-order.js';

const toDetails = (row: OrderModel): IOrderDetails => ({
  salesChannel: row.salesChannel,
  createdByUserId: row.createdByUserId,
  directSale: row.directSale,
  estimatedShippingFeeVnd: row.estimatedShippingFeeVnd,
  shippingFeePayer: row.shippingFeePayer,
  shippingQuote: row.shippingQuote,
  meeting: row.meeting,
  handoverCode: row.handoverCode,
  benefitSnapshot: row.benefitSnapshot,
  address: row.address,
  ward: row.ward,
  district: row.district,
  city: row.city,
  provinceCode: row.provinceCode,
  districtCode: row.districtCode,
  communeCode: row.communeCode,
  latitude: row.latitude,
  longitude: row.longitude,
  note: row.note,
  updatedAt: row.updatedAt as Date,
});

const POSTGRES_INTEGER_MAX = 2_147_483_647;

const toRead = (row: OrderModel): IReadOrder => ({ order: toOrder(row), details: toDetails(row) });

/** The amount `Order.outstandingVnd` gives. */
const OUTSTANDING = `CASE WHEN payment_status = 'PAID' OR status = 'CANCELLED' THEN 0
  ELSE GREATEST(total_vnd - prepaid_vnd, 0) END`;
const TO_CONFIRM = `status = 'PROCESSING' AND confirmed_at IS NULL AND prepaid_vnd >= upfront_due_vnd
  AND COALESCE(cancel_request->>'status', '') <> 'PENDING'`;
const AWAITS_ANSWER = `status <> 'CANCELLED' AND cancel_request->>'status' = 'PENDING'`;

const TABS: Readonly<Record<OrderTab, WhereOptions>> = {
  all: {},
  to_pay: { status: 'PROCESSING', prepaidVnd: 0, paymentPlan: { [Op.ne]: null } },
  to_ship: { status: 'PROCESSING', [Op.or]: [{ prepaidVnd: { [Op.gt]: 0 } }, { paymentPlan: null }] },
  shipping: { status: 'SHIPPED' },
  returns: { [Op.or]: [{ status: 'CANCELLED' }, { cancelRequest: { [Op.ne]: null } }] },
};

const inTab = (userId: number, tab: OrderTab, returnedOrderIds: readonly number[] = []): WhereOptions => ({
  [Op.and]: [{ userId }, returnedOrderIds.length ? { [Op.or]: [TABS[tab], { id: [...returnedOrderIds] }] } : TABS[tab]],
});

const ATTENTIONS: Readonly<Record<NonNullable<IOrderSearch['attention']>, string>> = {
  unpaid: `${OUTSTANDING} > 0`,
  to_confirm: TO_CONFIRM,
  cancellation: AWAITS_ANSWER,
};

@Injectable()
export class OrderReader implements IOrderReader {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly identity: IdentityFacade,
  ) {}

  async read(orderId: number, transaction?: ITransaction): Promise<IReadOrder | null> {
    const row = await OrderModel.findByPk(orderId, {
      include: [LINES],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toRead(row);
  }

  async listPaidForCourier(limit: number): Promise<IReadOrder[]> {
    const rows = await OrderModel.findAll({
      where: PAID_FOR_COURIER,
      include: [LINES],
      order: [['id', 'ASC']],
      limit,
    });
    return rows.map(toRead);
  }

  async listOnTheirWay(limit: number): Promise<IReadOrder[]> {
    const rows = await OrderModel.findAll({
      where: { ...PAID_FOR_COURIER, status: 'SHIPPED' },
      include: [LINES],
      order: [['id', 'ASC']],
      limit,
    });
    return rows.map(toRead);
  }

  async findPurchase(orderId: number): Promise<IPurchaseFacts | null> {
    const row = await OrderModel.findByPk(orderId, { include: [LINES] });
    if (!row) return null;
    const { totalVnd, phone, lines, createdAt: placedAt } = toOrder(row).props;
    const { clickId, clickIdType, hasMarketingConsent } = row;
    return { totalVnd, phone, placedAt, clickId, clickIdType, hasMarketingConsent, lines };
  }

  async listLines(orderIds: readonly number[]): Promise<ReadonlyMap<number, readonly IOrderLine[]>> {
    const rows = await OrderModel.findAll({ where: { id: [...new Set(orderIds)] }, include: [LINES] });
    return new Map(rows.map((row) => [row.id as number, toOrder(row).props.lines]));
  }

  async listGifts(orderIds: readonly number[]): Promise<ReadonlyMap<number, IOrder['gifts']>> {
    const rows = await OrderModel.findAll({ attributes: ['id', 'gifts'], where: { id: [...new Set(orderIds)] } });
    return new Map(rows.filter(({ gifts }) => gifts.length > 0).map(({ id, gifts }) => [id as number, gifts]));
  }

  listOfCustomer(
    customerUserId: number,
    tab: OrderTab,
    page: IPageRequest,
    returnedOrderIds?: readonly number[],
  ): Promise<IPage<IReadOrder>> {
    return this.list(inTab(customerUserId, tab, returnedOrderIds), page, ['createdAt', 'desc']);
  }

  async listAllOfCustomer(customerUserId: number): Promise<IReadOrder[]> {
    const rows = await OrderModel.findAll({
      where: { userId: customerUserId },
      include: [LINES],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
    });
    return rows.map(toRead);
  }

  countOfCustomer(customerUserId: number, tab: OrderTab): Promise<number> {
    return OrderModel.count({ where: inTab(customerUserId, tab) });
  }

  async listCancelled(customerUserId: number): Promise<ICancelledOrder[]> {
    const rows = await OrderModel.findAll({
      where: inTab(customerUserId, 'returns'),
      attributes: ['id', 'status', 'prepaidVnd', 'cancellationFeeVnd', 'cancelRequest'],
    });
    return rows.map(({ id, status, prepaidVnd, cancellationFeeVnd, cancelRequest }) => ({
      id: id as number,
      owedVnd: status === 'CANCELLED' ? prepaidVnd - cancellationFeeVnd : 0,
      awaitsAnswer: status !== 'CANCELLED' && cancelRequest?.status === 'PENDING',
    }));
  }

  async search({
    search,
    statuses,
    channels,
    attention,
    sort,
    direction,
    ...page
  }: IOrderSearch): Promise<IPage<IReadOrder>> {
    const conditions: WhereOptions[] = [
      ...(statuses ? [{ status: { [Op.in]: [...statuses] } }] : []),
      ...(channels ? [{ salesChannel: { [Op.in]: [...channels] } }] : []),
      ...(attention ? [literal(ATTENTIONS[attention])] : []),
      ...(search ? [this.matches(search, await this.identity.listIdsByEmail(search))] : []),
    ];
    return this.list({ [Op.and]: conditions }, page, [sort, direction]);
  }

  listBought(customerUserId: number, orderLimit: number): Promise<IBoughtProduct[]> {
    return this.sequelize.query<IBoughtProduct>(
      `SELECT line.product_id AS "productId", line.quantity, line.unit_price_vnd AS "unitPriceVnd",
              sale.created_at AS "orderedAt"
         FROM (SELECT id, created_at FROM orders."order" WHERE user_id = :customerUserId AND status <> 'CANCELLED'
                ORDER BY created_at DESC LIMIT :orderLimit) sale
         JOIN orders.order_item line ON line.order_id = sale.id
        WHERE line.product_id IS NOT NULL
        ORDER BY sale.created_at DESC, line.id`,
      { replacements: { customerUserId, orderLimit }, type: QueryTypes.SELECT },
    );
  }

  async countBoughtWith(productIds: readonly number[], orderLimit: number): Promise<ReadonlyMap<number, number>> {
    if (!productIds.length) return new Map();
    const rows = await this.sequelize.query<{ readonly productId: number; readonly count: number }>(
      `SELECT product_id AS "productId", sum(quantity)::int AS count
         FROM orders.order_item
        WHERE product_id NOT IN (:productIds)
          AND order_id IN (SELECT DISTINCT order_id FROM orders.order_item WHERE product_id IN (:productIds)
                            ORDER BY order_id DESC LIMIT :orderLimit)
        GROUP BY product_id`,
      { replacements: { productIds: [...productIds], orderLimit }, type: QueryTypes.SELECT },
    );
    return new Map(rows.map(({ productId, count }) => [productId, count]));
  }

  async stats(): Promise<IOrderStats> {
    const [stats] = await this.sequelize.query<IOrderStats>(
      `SELECT COUNT(*) FILTER (WHERE status = 'PROCESSING')::int AS processing,
              COUNT(*) FILTER (WHERE ${TO_CONFIRM})::int AS "toConfirm",
              COUNT(*) FILTER (WHERE status = 'SHIPPED')::int AS shipping,
              COALESCE(SUM(${OUTSTANDING}), 0)::float8 AS "receivableVnd",
              COUNT(*) FILTER (WHERE ${ATTENTIONS.unpaid})::int AS "unpaidOrders",
              COUNT(*) FILTER (WHERE ${AWAITS_ANSWER})::int AS "cancellationRequests"
         FROM orders."order"`,
      { type: QueryTypes.SELECT },
    );
    if (!stats) throw new Error('The database gave no figures of the orders.');
    return stats;
  }

  async listPurchases(userIds: readonly number[]): Promise<ICustomerPurchases[]> {
    if (!userIds.length) return [];
    return this.sequelize.query<ICustomerPurchases>(
      `SELECT user_id AS "userId", COUNT(*)::int AS "completedOrders",
              MAX(COALESCE(delivered_at, created_at)) AS "lastDeliveredAt"
         FROM orders."order" WHERE status = 'DELIVERED' AND user_id IN (:userIds) GROUP BY user_id`,
      { replacements: { userIds: [...userIds] }, type: QueryTypes.SELECT },
    );
  }

  listBuyers(request: { readonly minOrders: number; readonly afterUserId: number; readonly limit: number }) {
    return this.sequelize.query<Pick<ICustomerPurchases, 'userId' | 'completedOrders'>>(
      `SELECT user_id AS "userId", COUNT(*)::int AS "completedOrders"
         FROM orders."order" WHERE status = 'DELIVERED' AND user_id > :afterUserId
        GROUP BY user_id HAVING COUNT(*) >= :minOrders ORDER BY user_id LIMIT :limit`,
      { replacements: { ...request }, type: QueryTypes.SELECT },
    );
  }

  private async list(
    filter: WhereOptions,
    { page, perPage }: IPageRequest,
    [column, direction]: readonly [string, 'asc' | 'desc'],
  ): Promise<IPage<IReadOrder>> {
    const [rows, total] = await Promise.all([
      OrderModel.findAll({
        where: filter,
        include: [LINES],
        // The id keeps equal values in one order, so that no order is on two pages.
        order: [
          [column, direction],
          ['id', direction],
        ],
        limit: perPage,
        offset: (page - 1) * perPage,
      }),
      OrderModel.count({ where: filter }),
    ]);
    return { items: rows.map(toRead), page, perPage, total };
  }

  private matches(search: string, userIds: readonly number[]): WhereOptions {
    // As people write it: 901, #901 or the code on the transfer, MU901.
    const orderNumber = Number(search.replace(/^(?:#|mu)/i, ''));
    const phone = search.replace(/[\s.-]/g, '');
    return {
      [Op.or]: [
        ...(Number.isInteger(orderNumber) && orderNumber > 0 && orderNumber <= POSTGRES_INTEGER_MAX
          ? [{ id: orderNumber }]
          : []),
        foldedContains(['recipient_name'], search),
        ...(phone ? [{ phone: { [Op.iLike]: containsPattern(phone) } }] : []),
        ...(userIds.length ? [{ userId: [...userIds] }] : []),
      ],
    };
  }
}
