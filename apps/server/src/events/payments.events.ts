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
    /** It arrived with the order: `OrderPlaced` tells about it already. */
    isAtPlacement: z.boolean().optional(),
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
