import { z } from 'zod';
import { defineEvent } from './define-event.js';

export const orderCancelledEvent = defineEvent(
  'orders.OrderCancelled.v1',
  z.object({ orderId: z.int().positive(), reason: z.string().min(1).max(1000) }),
);
export type OrderCancelledPayload = z.infer<typeof orderCancelledEvent.schema>;
