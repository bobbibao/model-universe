import { z } from 'zod';
import { defineEvent } from './define-event.js';

const id = z.int().positive();
const returnSchema = z.object({ returnId: id, orderId: id, customerUserId: id });
const offerSchema = returnSchema.extend({
  /** Which offer: a return can have several, one after the other. */
  version: id,
  outcome: z.enum(['parts', 'exchange', 'repair', 'partial_refund', 'full_refund', 'compensation']),
  refundVnd: z.int().nonnegative(),
});

/** A customer wants to give goods back; staff look at the video. */
export const returnRequestedEvent = defineEvent(
  'returns.ReturnRequested.v1',
  returnSchema.extend({
    items: z.array(z.object({ productName: z.string(), quantity: id, reason: z.string() })),
  }),
);

/** The shop agreed that something is wrong, so there is a code now. */
export const complaintConfirmedEvent = defineEvent(
  'returns.ComplaintConfirmed.v1',
  returnSchema.extend({ isOpenedByShop: z.boolean() }),
);

/** The shop has to see more before it decides. */
export const evidenceRequestedEvent = defineEvent(
  'returns.EvidenceRequested.v1',
  returnSchema.extend({ note: z.string(), dueAt: z.iso.datetime() }),
);

/** The customer sent what the shop asked for. */
export const evidenceAddedEvent = defineEvent(
  'returns.EvidenceAdded.v1',
  returnSchema.extend({ hasNote: z.boolean(), addedAt: z.iso.datetime() }),
);

/** The goods arrived. */
export const returnReceivedEvent = defineEvent(
  'returns.ReturnReceived.v1',
  returnSchema.extend({ proposedRefundVnd: z.int().nonnegative(), note: z.string().nullable() }),
);

export const returnRejectedEvent = defineEvent('returns.ReturnRejected.v1', returnSchema.extend({ note: z.string() }));

/** The shop proposed how to settle a return; the customer has to answer. */
export const supportOfferedEvent = defineEvent('returns.SupportOffered.v1', offerSchema);

export const supportAnsweredEvent = defineEvent(
  'returns.SupportAnswered.v1',
  offerSchema.extend({
    decision: z.enum(['accepted', 'rejected']),
    /** The customer wrote what should change; the words stay in the history of the return. */
    hasNote: z.boolean(),
  }),
);

/** The shop did what the customer accepted. */
export const supportCompletedEvent = defineEvent('returns.SupportCompleted.v1', offerSchema);

/** Money of a delivered order went back, for a return or as goodwill. */
export const saleRefundedEvent = defineEvent(
  'returns.SaleRefunded.v1',
  z.object({ orderId: id, amountVnd: z.int().positive() }),
);
