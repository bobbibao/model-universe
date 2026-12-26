import { z } from 'zod';
import { defineEvent } from './define-event.js';

const refundSchema = z.object({
  refundId: z.int().positive(),
  purpose: z.enum(['purchase_refund', 'hold_refund', 'pawn_credit_refund', 'pawn_disposal_surplus']),
  /** The order, reservation or pawn contract the money belongs to. */
  entityId: z.int().positive(),
  amountVnd: z.int().positive(),
});

/** A refund waits for the approval of a second person. */
export const refundRequestedEvent = defineEvent(
  'refunds.RefundRequested.v1',
  refundSchema.extend({
    /** The customer named the account; otherwise staff did. */
    isByCustomer: z.boolean(),
  }),
);

export const refundDecidedEvent = defineEvent(
  'refunds.RefundDecided.v1',
  refundSchema.extend({ isApproved: z.boolean() }),
);

/** Money the shop owes a customer did not go out by itself, and staff must look at it. */
export const refundNeedsAttentionEvent = defineEvent(
  'refunds.RefundNeedsAttention.v1',
  refundSchema.extend({
    /**
     * `payout_failed`: payOS refused the transfer, and the shop still owes the money. `payout_unconfirmed`: payOS was
     * asked and its answer is not known; nobody may request another refund. `returned_to_review`: an automatic refund
     * was not sent and waits for a second person.
     */
    problem: z.enum(['payout_failed', 'payout_unconfirmed', 'returned_to_review']),
    detail: z.string(),
  }),
);

/** The customer's money left the shop's account; the ledger of the module that owed it has the entry. */
export const refundCompletedEvent = defineEvent(
  'refunds.RefundCompleted.v1',
  refundSchema.extend({
    externalReference: z.string(),
    verifiedBy: z.enum(['bank_signature', 'payos_signed_api', 'owner']),
  }),
);
