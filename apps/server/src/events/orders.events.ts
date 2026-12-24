import { z } from 'zod';
import { defineEvent } from './define-event.js';

const orderSchema = z.object({ orderId: z.int().positive() });

/** A customer's order exists, with its stock and vouchers taken. Its upfront payment may have arrived with it. */
export const orderPlacedEvent = defineEvent(
  'orders.OrderPlaced.v1',
  z.object({ orderId: z.int().positive(), customerUserId: z.int().positive() }),
);

/** Staff accepted the order; its waybill can be made. */
export const orderConfirmedEvent = defineEvent('orders.OrderConfirmed.v1', orderSchema);
export const orderShippedEvent = defineEvent('orders.OrderShipped.v1', orderSchema);
export const orderDeliveredEvent = defineEvent('orders.OrderDelivered.v1', orderSchema);

/** The stock is back already; QRs, vouchers and a linked hold follow. */
export const orderCancelledEvent = defineEvent(
  'orders.OrderCancelled.v1',
  orderSchema.extend({
    reason: z.string().min(1).max(1000),
    cancelledBy: z.enum(['customer', 'staff', 'system']),
  }),
);
export type OrderCancelledPayload = z.infer<typeof orderCancelledEvent.schema>;

/** Delivered and paid in full: points, vouchers and reviews count from here. */
export const orderCompletedEvent = defineEvent(
  'orders.OrderCompleted.v1',
  z.object({ orderId: z.int().positive(), customerUserId: z.int().positive().nullable() }),
);

/** There is money to give back or a waybill to cancel, so staff decide. */
export const orderCancellationRequestedEvent = defineEvent('orders.OrderCancellationRequested.v1', orderSchema);
export const orderCancellationRejectedEvent = defineEvent(
  'orders.OrderCancellationRejected.v1',
  orderSchema.extend({ note: z.string().min(1) }),
);
