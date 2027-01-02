import type { z } from 'zod';
import { contactReceivedEvent, productRestockedEvent, reviewPostedEvent } from '#events/engagement.events.js';
import { connectionAllowedEvent } from '#events/connections.events.js';
import { incidentReportedEvent } from '#events/audit.events.js';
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
import {
  orderCancellationRejectedEvent,
  orderCancellationRequestedEvent,
  orderCancelledEvent,
  orderCompletedEvent,
  orderConfirmedEvent,
  orderDeliveredEvent,
  orderPlacedEvent,
  orderShippedEvent,
} from '#events/orders.events.js';
import { accountReferredEvent, profileCompletedEvent } from '#events/identity.events.js';
import {
  claimChangedEvent,
  pointsEarnedEvent,
  promotionProblemsFoundEvent,
  voucherExpiringEvent,
} from '#events/loyalty.events.js';
import { stockReceivedEvent } from '#events/inventory.events.js';
import { adsStoppedEvent } from '#events/marketing.events.js';
import { paymentConfirmedEvent, paymentProblemDetectedEvent } from '#events/payments.events.js';
import {
  refundCompletedEvent,
  refundDecidedEvent,
  refundNeedsAttentionEvent,
  refundRequestedEvent,
} from '#events/refunds.events.js';
import {
  reservationChangedEvent,
  reservationDeadlineNearEvent,
  reservationPaidEvent,
  reservationPaymentUnallocatedEvent,
} from '#events/reservations.events.js';
import {
  meetingChangeRequestedEvent,
  meetingConfirmedEvent,
  orderHandedOverEvent,
  parcelHeavierEvent,
  shipmentMovedEvent,
  waybillBookedEvent,
  waybillFailedEvent,
} from '#events/shipping.events.js';
import {
  complaintConfirmedEvent,
  evidenceAddedEvent,
  evidenceRequestedEvent,
  returnReceivedEvent,
  returnRejectedEvent,
  returnRequestedEvent,
  saleRefundedEvent,
  supportAnsweredEvent,
  supportCompletedEvent,
  supportOfferedEvent,
} from '#events/returns.events.js';
import {
  buybackEvidenceRequestedEvent,
  buybackOfferedEvent,
  buybackPaidEvent,
  buybackReceivedEvent,
  conditionCaseDecidedEvent,
  pawnChangedEvent,
  pawnDueEvent,
  tradeInEvidenceAddedEvent,
  tradeInRequestedEvent,
} from '#events/trade-in.events.js';

const DEFINITIONS: readonly IEventDefinition<z.ZodType>[] = [
  orderConfirmedEvent,
  orderPlacedEvent,
  orderShippedEvent,
  orderDeliveredEvent,
  orderCancelledEvent,
  orderCompletedEvent,
  orderCancellationRequestedEvent,
  orderCancellationRejectedEvent,
  paymentConfirmedEvent,
  paymentProblemDetectedEvent,
  refundRequestedEvent,
  waybillBookedEvent,
  shipmentMovedEvent,
  waybillFailedEvent,
  meetingChangeRequestedEvent,
  meetingConfirmedEvent,
  orderHandedOverEvent,
  parcelHeavierEvent,
  reservationChangedEvent,
  reservationDeadlineNearEvent,
  reservationPaidEvent,
  reservationPaymentUnallocatedEvent,
  refundDecidedEvent,
  refundNeedsAttentionEvent,
  refundCompletedEvent,
  returnRequestedEvent,
  complaintConfirmedEvent,
  evidenceRequestedEvent,
  evidenceAddedEvent,
  returnReceivedEvent,
  returnRejectedEvent,
  supportOfferedEvent,
  supportAnsweredEvent,
  supportCompletedEvent,
  saleRefundedEvent,
  partnerReviewRequestedEvent,
  partnerDecidedEvent,
  listingSubmittedEvent,
  listingModeratedEvent,
  listingWithdrawnEvent,
  guaranteeAcceptedEvent,
  guaranteeTransferRecordedEvent,
  tradeInRequestedEvent,
  tradeInEvidenceAddedEvent,
  buybackPaidEvent,
  conditionCaseDecidedEvent,
  buybackEvidenceRequestedEvent,
  buybackOfferedEvent,
  buybackReceivedEvent,
  pawnChangedEvent,
  pawnDueEvent,
  accountReferredEvent,
  profileCompletedEvent,
  claimChangedEvent,
  pointsEarnedEvent,
  voucherExpiringEvent,
  contactReceivedEvent,
  productRestockedEvent,
  reviewPostedEvent,
  promotionProblemsFoundEvent,
  stockReceivedEvent,
  adsStoppedEvent,
  incidentReportedEvent,
  connectionAllowedEvent,
];

/** Throws for a type nobody defined, both when it is published and when it is delivered. */
export const eventDefinition = (type: string): IEventDefinition<z.ZodType> => {
  const definition = DEFINITIONS.find((candidate) => candidate.type === type);
  if (!definition) throw new Error(`Unknown event type ${type}: add its definition to event-definitions.ts.`);
  return definition;
};
