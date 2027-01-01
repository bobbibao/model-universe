import { col, type Includeable, literal, Op, type WhereOptions } from 'sequelize';
import type { ICancellation, ICancelRequest } from '../../domain/cancellation.policy.js';
import { Order } from '../../domain/order.entity.js';
import { OrderItemModel } from './order-item.model.js';
import type { IStoredCancelRequest, OrderModel } from './order.model.js';

/** A query of its own: `FOR UPDATE` locks the orders and not their lines. */
export const LINES = { model: OrderItemModel, separate: true, order: [['id', 'ASC']] } satisfies Includeable;

/** Older orders say that they were cancelled, but not why, by whom or when. */
const toCancellation = (row: OrderModel): ICancellation | null =>
  row.cancelReason && row.cancelledBy
    ? {
        reason: row.cancelReason,
        note: row.cancelNote,
        by: row.cancelledBy,
        at: row.cancelledAt ?? (row.updatedAt as Date),
      }
    : null;

const toCancelRequest = (stored: IStoredCancelRequest): ICancelRequest => ({
  reason: stored.reason,
  note: stored.note,
  requestedAt: new Date(stored.requestedAt),
  status: stored.status,
  decidedAt: stored.decidedAt ? new Date(stored.decidedAt) : null,
  decidedByUserId: stored.decidedByUserId ?? null,
  decisionNote: stored.decisionNote ?? null,
});

/** Courier orders in progress with their upfront money, whose customer does not ask to cancel. */
export const PAID_FOR_COURIER = {
  status: 'PROCESSING',
  fulfillmentMethod: 'COURIER_COD',
  prepaidVnd: { [Op.gt]: 0, [Op.gte]: col('upfront_due_vnd') },
  [Op.and]: literal(`COALESCE(cancel_request->>'status', '') <> 'PENDING'`),
} satisfies WhereOptions;

export const toStoredCancelRequest = (request: ICancelRequest): IStoredCancelRequest => ({
  ...request,
  requestedAt: request.requestedAt.toISOString(),
  decidedAt: request.decidedAt?.toISOString() ?? null,
});

/** Orders from before the voucher rules keep no such part; their voucher was the whole discount. */
const voucherDiscountOf = ({ benefitSnapshot, discountVnd }: OrderModel): number => {
  const voucher = benefitSnapshot?.voucher as { readonly discountVnd?: unknown } | null | undefined;
  if (voucher === undefined) return discountVnd;
  return typeof voucher?.discountVnd === 'number' ? voucher.discountVnd : 0;
};

export const toOrder = (row: OrderModel): Order =>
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
    voucherDiscountVnd: voucherDiscountOf(row),
    freeshipCode: row.freeshipCode,
    recipientName: row.recipientName,
    phone: row.phone,
    cancellation: toCancellation(row),
    cancelRequest: row.cancelRequest && toCancelRequest(row.cancelRequest),
    fulfillmentMethod: row.fulfillmentMethod,
    confirmedAt: row.confirmedAt,
    confirmedByUserId: row.confirmedByUserId,
    paymentDueAt: row.paymentDueAt,
    deliveredAt: row.deliveredAt ?? (row.status === 'DELIVERED' ? (row.updatedAt as Date) : null),
    returnWindowHours: row.returnWindowHours,
    createdAt: row.createdAt as Date,
    gifts: row.gifts,
    lines: row.items.map(({ id, productId, productName, imageUrl, quantity, unitPriceVnd, modelSnapshot }) => ({
      id: id as number,
      productId,
      productName,
      imageUrl,
      quantity,
      unitPriceVnd,
      snapshot: modelSnapshot,
    })),
  });
