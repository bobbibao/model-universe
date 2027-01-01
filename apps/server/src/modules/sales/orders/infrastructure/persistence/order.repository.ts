import { RETURN_WINDOW_HOURS } from '@mu/domain';
import { Injectable } from '@nestjs/common';
import { col, fn, literal, Op, where, type WhereOptions } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IOrderRepository, IPlacedOrder } from '../../application/ports/order.repository.interface.js';
import type { INewOrder, INewSale } from '../../domain/new-order.js';
import type { Order } from '../../domain/order.entity.js';
import { OrderItemModel } from './order-item.model.js';
import { OrderModel } from './order.model.js';
import { LINES, PAID_FOR_COURIER, toOrder, toStoredCancelRequest } from './to-order.js';

const inside = (transaction: ITransaction | undefined) => ({
  transaction: transaction ? toSequelizeTransaction(transaction) : null,
});

/** Older orders do not say when they were delivered or cancelled; their last change does. */
const lastChangeOr = (column: string) => fn('COALESCE', col(column), col('OrderModel.updated_at'));

/** Unpaid orders in progress that also meet these conditions, the oldest first. */
const listIds = async (conditions: readonly WhereOptions[], limit: number): Promise<number[]> => {
  const rows = await OrderModel.findAll({
    attributes: ['id'],
    where: { [Op.and]: [{ status: 'PROCESSING', prepaidVnd: 0 }, ...conditions] },
    order: [['id', 'ASC']],
    limit,
  });
  return rows.map(({ id }) => id as number);
};

const NO_OPEN_REQUEST = literal(`COALESCE(cancel_request->>'status', '') <> 'PENDING'`);

/** Answers with the id of the order. */
const addLines = async (order: OrderModel, lines: INewOrder['lines'], transaction: ITransaction): Promise<number> => {
  const orderId = order.id as number;
  await OrderItemModel.bulkCreate(
    lines.map(({ snapshot, ...line }) => ({ ...line, orderId, modelSnapshot: snapshot })),
    inside(transaction),
  );
  return orderId;
};

@Injectable()
export class OrderRepository implements IOrderRepository {
  async add(order: INewOrder, transaction: ITransaction): Promise<number> {
    const { customerUserId, recipient, area, attribution, lines, ...facts } = order;
    const isPaidUpfront = order.upfrontDueVnd === order.totalVnd;
    const row = await OrderModel.create(
      {
        ...facts,
        ...recipient,
        ...area,
        ...attribution,
        userId: customerUserId,
        salesChannel: 'WEBSITE',
        status: 'PROCESSING',
        returnWindowHours: RETURN_WINDOW_HOURS,
        paymentStatus: 'PENDING',
        prepaidVnd: 0,
        cancellationFeeVnd: 0,
        // A deposit leaves the rest to cash on delivery.
        paymentSource: isPaidUpfront ? 'BANK_TRANSFER' : 'TRANSFER_PLUS_COD',
        requiresCollectionConfirmation: true,
        estimatedShippingFeeVnd: order.shippingFeeVnd,
        shippingFeePayer: order.fulfillmentMethod === 'COURIER_COD' ? 'shop' : null,
      },
      inside(transaction),
    );
    return addLines(row, lines, transaction);
  }

  async addSale(sale: INewSale, transaction: ITransaction): Promise<number> {
    const { totalVnd, fulfillment, payment, recipient, lines, staffUserId } = sale;
    const now = new Date();
    const isHandedOver = fulfillment === 'HANDOVER';
    const isPaidAhead = !isHandedOver && payment !== 'UNPAID';
    const row = await OrderModel.create(
      {
        ...recipient,
        note: sale.note,
        userId: sale.customerUserId,
        salesChannel: sale.channel,
        createdByUserId: staffUserId,
        directSale: { fulfillment, payment },
        directSaleKey: sale.saleKey,
        checkoutDigest: sale.saleDigest,
        status: isHandedOver ? 'DELIVERED' : 'PROCESSING',
        deliveredAt: isHandedOver ? now : null,
        returnWindowHours: RETURN_WINDOW_HOURS,
        // Making the sale confirms it.
        confirmedAt: now,
        confirmedByUserId: staffUserId,
        paymentStatus: 'PENDING',
        requiresCollectionConfirmation: true,
        paymentSource: payment === 'UNPAID' ? 'COD' : payment,
        paymentPlan: isPaidAhead ? 'full' : null,
        upfrontDueVnd: isPaidAhead ? totalVnd : 0,
        prepaidVnd: 0,
        subtotalVnd: totalVnd,
        totalVnd,
        discountVnd: 0,
        shippingFeeVnd: 0,
        shippingDiscountVnd: 0,
        estimatedShippingFeeVnd: 0,
        cancellationFeeVnd: 0,
      },
      inside(transaction),
    );
    return addLines(row, lines, transaction);
  }

  async findSale(saleKey: string, transaction?: ITransaction): Promise<IPlacedOrder | null> {
    const row = await OrderModel.findOne({
      attributes: ['id', 'checkoutDigest'],
      where: { directSaleKey: saleKey },
      ...inside(transaction),
    });
    return row && { orderId: row.id as number, checkoutDigest: row.checkoutDigest };
  }

  async findPlaced(
    customerUserId: number,
    checkoutKey: string,
    transaction?: ITransaction,
  ): Promise<IPlacedOrder | null> {
    const row = await OrderModel.findOne({
      attributes: ['id', 'checkoutDigest'],
      where: { userId: customerUserId, checkoutKey },
      ...inside(transaction),
    });
    return row && { orderId: row.id as number, checkoutDigest: row.checkoutDigest };
  }

  async find(id: number, transaction?: ITransaction): Promise<Order | null> {
    const row = await OrderModel.findByPk(id, { include: [LINES], ...inside(transaction) });
    return row && toOrder(row);
  }

  async lock(ids: readonly number[], transaction: ITransaction): Promise<Order[]> {
    const { LOCK } = toSequelizeTransaction(transaction);
    const rows = await OrderModel.findAll({
      where: { id: { [Op.in]: [...ids] } },
      include: [LINES],
      order: [['id', 'ASC']],
      lock: LOCK.UPDATE,
      ...inside(transaction),
    });
    return rows.map(toOrder);
  }

  async orderIdsOf(lineIds: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, number>> {
    const rows = await OrderItemModel.findAll({
      attributes: ['id', 'orderId'],
      where: { id: { [Op.in]: [...lineIds] } },
      ...inside(transaction),
    });
    return new Map(rows.map(({ id, orderId }) => [id as number, orderId]));
  }

  async listLineIds(productId: number): Promise<number[]> {
    const rows = await OrderItemModel.findAll({ attributes: ['id'], where: { productId }, order: [['id', 'DESC']] });
    return rows.map(({ id }) => id as number);
  }

  async hasSales(productIds: readonly number[], transaction?: ITransaction): Promise<boolean> {
    const row = await OrderItemModel.findOne({
      attributes: ['id'],
      where: { productId: { [Op.in]: [...productIds] } },
      ...inside(transaction),
    });
    return row !== null;
  }

  async listDelivered(customerUserId: number, since: Date, limit: number): Promise<Order[]> {
    const rows = await OrderModel.findAll({
      where: {
        [Op.and]: [
          { userId: customerUserId, status: 'DELIVERED' },
          where(lastChangeOr('delivered_at'), { [Op.gte]: since }),
        ],
      },
      include: [LINES],
      order: [['id', 'DESC']],
      limit,
    });
    return rows.map(toOrder);
  }

  async listRefundable(cancelledSince: Date): Promise<number[]> {
    const rows = await OrderModel.findAll({
      attributes: ['id'],
      where: {
        [Op.and]: [
          { status: 'CANCELLED', userId: { [Op.ne]: null }, prepaidVnd: { [Op.gt]: 0 }, cancellationFeeVnd: 0 },
          where(lastChangeOr('cancelled_at'), { [Op.gt]: cancelledSince }),
        ],
      },
      order: [['id', 'ASC']],
    });
    return rows.map(({ id }) => id as number);
  }

  listUnpaidOverdue(now: Date, limit: number): Promise<number[]> {
    // The same deadline as `Order.paymentDeadline`.
    const deadline = literal(`COALESCE(payment_due_at, created_at + interval '24 hours')`);
    return listIds([{ paymentPlan: { [Op.ne]: null } }, where(deadline, { [Op.lt]: now })], limit);
  }

  async listToConfirm(placedBefore: Date, limit: number): Promise<Order[]> {
    const rows = await OrderModel.findAll({
      where: {
        status: 'PROCESSING',
        confirmedAt: null,
        createdAt: { [Op.lt]: placedBefore },
        prepaidVnd: { [Op.gte]: col('upfront_due_vnd') },
        [Op.and]: NO_OPEN_REQUEST,
      },
      include: [LINES],
      order: [['createdAt', 'ASC']],
      limit,
    });
    return rows.map(toOrder);
  }

  async listReadyToShip(limit: number): Promise<number[]> {
    const rows = await OrderModel.findAll({
      attributes: ['id'],
      where: { ...PAID_FOR_COURIER, confirmedAt: { [Op.ne]: null } },
      order: [['id', 'ASC']],
      limit,
    });
    return rows.map(({ id }) => id as number);
  }

  listUnansweredRequests(askedBefore: Date, limit: number): Promise<number[]> {
    const askedAt = literal(`(cancel_request->>'requestedAt')::timestamptz`);
    return listIds([{ cancelRequest: { status: 'PENDING' } }, where(askedAt, { [Op.lt]: askedBefore })], limit);
  }

  async saveProgress({ props }: Order, transaction: ITransaction): Promise<void> {
    const { cancellation, cancelRequest } = props;
    await OrderModel.update(
      {
        status: props.status,
        paymentStatus: props.paymentStatus,
        confirmedAt: props.confirmedAt,
        confirmedByUserId: props.confirmedByUserId,
        deliveredAt: props.deliveredAt,
        cancellationFeeVnd: props.cancellationFeeVnd,
        cancelReason: cancellation?.reason ?? null,
        cancelNote: cancellation?.note ?? null,
        cancelledBy: cancellation?.by ?? null,
        cancelledAt: cancellation?.at ?? null,
        cancelRequest: cancelRequest && toStoredCancelRequest(cancelRequest),
      },
      { where: { id: props.id }, ...inside(transaction) },
    );
  }

  async saveMeeting(
    orderId: number,
    meeting: Readonly<Record<string, unknown>>,
    transaction: ITransaction,
  ): Promise<void> {
    await OrderModel.update({ meeting }, { where: { id: orderId }, ...inside(transaction) });
  }

  async savePayment({ props }: Order, transaction: ITransaction): Promise<void> {
    await OrderModel.update(
      {
        paymentStatus: props.paymentStatus,
        prepaidVnd: props.prepaidVnd,
        paymentSource: props.paymentSource,
        requiresCollectionConfirmation: props.requiresCollectionConfirmation,
      },
      { where: { id: props.id }, ...inside(transaction) },
    );
  }
}
