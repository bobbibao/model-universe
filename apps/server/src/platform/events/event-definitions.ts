import type { z } from 'zod';
import type { IEventDefinition } from '#events/define-event.js';
import { profileCompletedEvent } from '#events/identity.events.js';
import { orderCancelledEvent, orderCompletedEvent } from '#events/orders.events.js';
import { paymentConfirmedEvent, paymentProblemDetectedEvent } from '#events/payments.events.js';
import {
  refundCompletedEvent,
  refundDecidedEvent,
  refundNeedsAttentionEvent,
  refundRequestedEvent,
} from '#events/refunds.events.js';

const DEFINITIONS: readonly IEventDefinition<z.ZodType>[] = [
  orderCancelledEvent,
  orderCompletedEvent,
  paymentConfirmedEvent,
  paymentProblemDetectedEvent,
  refundRequestedEvent,
  refundDecidedEvent,
  refundNeedsAttentionEvent,
  refundCompletedEvent,
  profileCompletedEvent,
];

/** Throws for a type nobody defined, both when it is published and when it is delivered. */
export const eventDefinition = (type: string): IEventDefinition<z.ZodType> => {
  const definition = DEFINITIONS.find((candidate) => candidate.type === type);
  if (!definition) throw new Error(`Unknown event type ${type}: add its definition to event-definitions.ts.`);
  return definition;
};
