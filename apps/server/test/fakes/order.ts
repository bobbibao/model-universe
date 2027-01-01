import { type IOrder, Order } from '#modules/sales/orders/domain/order.entity.js';

export const createdAt = new Date('2026-12-01T00:00:00Z');
/** An order in progress that waits for its deposit, unless a test says otherwise. */
export const order = (facts: Partial<IOrder> = {}): Order =>
  Order.restore({
    id: 7,
    customerUserId: 1,
    status: 'PROCESSING',
    paymentStatus: 'PENDING',
    subtotalVnd: 1_000_000,
    discountVnd: 0,
    shippingFeeVnd: 0,
    shippingDiscountVnd: 0,
    totalVnd: 1_000_000,
    prepaidVnd: 0,
    upfrontDueVnd: 200_000,
    paymentPlan: 'deposit',
    paymentSource: 'TRANSFER_PLUS_COD',
    requiresCollectionConfirmation: true,
    cancellationFeeVnd: 0,
    cancellation: null,
    cancelRequest: null,
    fulfillmentMethod: null,
    confirmedAt: null,
    confirmedByUserId: null,
    couponCode: null,
    voucherDiscountVnd: 0,
    freeshipCode: null,
    recipientName: 'Nguyễn Văn A',
    phone: '0900000000',
    paymentDueAt: null,
    deliveredAt: null,
    returnWindowHours: 24,
    createdAt,
    lines: [],
    gifts: [],
    ...facts,
  });
