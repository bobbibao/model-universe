import type { z } from 'zod';
import type { IEventDefinition } from '#events/define-event.js';
import {
  guaranteeAcceptedEvent,
  guaranteeTransferRecordedEvent,
  listingModeratedEvent,
  listingSubmittedEvent,
  listingWithdrawnEvent,
  partnerDecidedEvent,
  partnerReviewRequestedEvent,
} from '#events/marketplace.events.js';
import { orderCancelledEvent, orderCompletedEvent } from '#events/orders.events.js';
import { paymentConfirmedEvent, paymentProblemDetectedEvent } from '#events/payments.events.js';
import {
  refundCompletedEvent,
  refundDecidedEvent,
  refundNeedsAttentionEvent,
  refundRequestedEvent,
} from '#events/refunds.events.js';
import {
  buybackEvidenceRequestedEvent,
  buybackOfferedEvent,
  buybackReceivedEvent,
  conditionCaseDecidedEvent,
  pawnDueEvent,
  tradeInEvidenceAddedEvent,
  tradeInRequestedEvent,
} from '#events/trade-in.events.js';

const DEFINITIONS: readonly IEventDefinition<z.ZodType>[] = [
  orderCancelledEvent,
  orderCompletedEvent,
  paymentConfirmedEvent,
  paymentProblemDetectedEvent,
  refundRequestedEvent,
  refundDecidedEvent,
  refundNeedsAttentionEvent,
  refundCompletedEvent,
  partnerReviewRequestedEvent,
  partnerDecidedEvent,
  listingSubmittedEvent,
  listingModeratedEvent,
  listingWithdrawnEvent,
  guaranteeAcceptedEvent,
  guaranteeTransferRecordedEvent,
  tradeInRequestedEvent,
  tradeInEvidenceAddedEvent,
  conditionCaseDecidedEvent,
  buybackEvidenceRequestedEvent,
  buybackOfferedEvent,
  buybackReceivedEvent,
  pawnDueEvent,
];

/** Throws for a type nobody defined, both when it is published and when it is delivered. */
export const eventDefinition = (type: string): IEventDefinition<z.ZodType> => {
  const definition = DEFINITIONS.find((candidate) => candidate.type === type);
  if (!definition) throw new Error(`Unknown event type ${type}: add its definition to event-definitions.ts.`);
  return definition;
};
