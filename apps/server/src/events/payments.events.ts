import { z } from 'zod';
import { defineEvent } from './define-event.js';

const vnd = z.int().nonnegative();

/** Money in the ledger: an upfront transfer (`receipt`), one more before shipping (`topup`) or the COD balance. */
export const paymentConfirmedEvent = defineEvent(
  'payments.PaymentConfirmed.v1',
  z.object({
    orderId: z.int().positive(),
    kind: z.enum(['receipt', 'topup', 'collection']),
    amountVnd: vnd.positive(),
    /** Everything received for the order so far, this payment included. */
    receivedVnd: vnd.positive(),
    isSettled: z.boolean(),
    externalReference: z.string(),
    verifiedBy: z.enum(['payos', 'staff']),
  }),
);

/** Real money that staff must look at: too little, too much, or for something that can no longer be paid. */
export const paymentProblemDetectedEvent = defineEvent(
  'payments.PaymentProblemDetected.v1',
  z.object({
    payable: z.object({ type: z.string(), id: z.int().positive() }),
    problem: z.enum(['underpaid', 'overpaid', 'not_applicable']),
    transferredVnd: vnd.positive(),
    expectedVnd: vnd,
    /** The part of the transfer that is not in the ledger and belongs to the customer. */
    unappliedVnd: vnd,
    externalReference: z.string(),
    reason: z.string().optional(),
  }),
);
export type PaymentProblemDetectedPayload = z.infer<typeof paymentProblemDetectedEvent.schema>;

const refundSchema = z.object({
  refundId: z.int().positive(),
  purpose: z.enum(['purchase_refund', 'hold_refund', 'pawn_credit_refund', 'pawn_disposal_surplus']),
  /** The order, reservation or pawn contract the money belongs to. */
  entityId: z.int().positive(),
  amountVnd: vnd.positive(),
});

/** A refund waits for the approval of a second person. */
export const refundRequestedEvent = defineEvent(
  'payments.RefundRequested.v1',
  refundSchema.extend({
    /** The customer named the account; otherwise staff did. */
    isByCustomer: z.boolean(),
  }),
);

export const refundDecidedEvent = defineEvent(
  'payments.RefundDecided.v1',
  refundSchema.extend({ isApproved: z.boolean() }),
);

/** Money the shop owes a customer did not go out by itself, and staff must look at it. */
export const refundNeedsAttentionEvent = defineEvent(
  'payments.RefundNeedsAttention.v1',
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

/** The bank sent a refund to the customer; the ledger of the module that owed it has the entry. */
export const refundCompletedEvent = defineEvent(
  'payments.RefundCompleted.v1',
  refundSchema.extend({
    externalReference: z.string(),
    verifiedBy: z.enum(['bank_signature', 'payos_signed_api']),
  }),
);
