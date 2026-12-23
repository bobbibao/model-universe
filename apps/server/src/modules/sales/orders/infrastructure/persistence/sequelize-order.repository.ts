import { Injectable } from '@nestjs/common';
import { col, fn, type Includeable, Op, where } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IOrderRepository } from '../../application/ports/order.repository.interface.js';
import { Order } from '../../domain/order.entity.js';
import { OrderItemModel } from './order-item.model.js';
import { OrderModel } from './order.model.js';

const inside = (transaction: ITransaction | undefined) => ({
  transaction: transaction ? toSequelizeTransaction(transaction) : null,
});
/** A query of its own: `FOR UPDATE` locks the orders and not their lines. */
const LINES = { model: OrderItemModel, separate: true, order: [['id', 'ASC']] } satisfies Includeable;

/** Older orders do not say when they were delivered or cancelled; their last change does. */
const lastChangeOr = (column: string) => fn('COALESCE', col(column), col('OrderModel.updated_at'));

const toOrder = (row: OrderModel): Order =>
  Order.restore({
    id: row.id as number,
    customerUserId: row.userId,
    status: row.status,
    paymentStatus: row.paymentStatus,
    subtotalVnd: row.subtotalVnd,
    discountVnd: row.discountVnd,
    shippingFeeVnd: row.shippingFeeVnd,
    shippingDiscountVnd: row.shippingDiscountVnd,
    totalVnd: row.totalVnd,
    prepaidVnd: row.prepaidVnd,
    upfrontDueVnd: row.upfrontDueVnd,
    paymentPlan: row.paymentPlan,
    paymentSource: row.paymentSource,
    requiresCollectionConfirmation: row.requiresCollectionConfirmation,
    cancellationFeeVnd: row.cancellationFeeVnd,
    couponCode: row.couponCode,
    recipientName: row.recipientName,
    phone: row.phone,
    paymentDueAt: row.paymentDueAt,
    deliveredAt: row.deliveredAt ?? (row.status === 'DELIVERED' ? (row.updatedAt as Date) : null),
    createdAt: row.createdAt as Date,
    lines: row.items.map(({ id, productId, productName, imageUrl, quantity, unitPriceVnd }) => ({
      id: id as number,
      productId,
      productName,
      imageUrl,
      quantity,
      unitPriceVnd,
    })),
  });

@Injectable()
export class SequelizeOrderRepository implements IOrderRepository {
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
