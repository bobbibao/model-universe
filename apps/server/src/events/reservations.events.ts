import { z } from 'zod';
import { defineEvent } from './define-event.js';

const id = z.int().positive();
const hold = z.object({ reservationId: id, customerUserId: id });

/** Something happened to a hold; `eventId` is its entry in the history of the hold. */
export const reservationChangedEvent = defineEvent(
  'reservations.Changed.v1',
  hold.extend({ eventId: id, action: z.string() }),
);

/** Verified money counts for a hold. The goods are held once a fifth of the price arrived. */
export const reservationPaidEvent = defineEvent(
  'reservations.Paid.v1',
  hold.extend({
    productName: z.string(),
    amountVnd: z.int().positive(),
    /** Everything that counts so far, this payment included. */
    paidVnd: z.int().positive(),
    totalVnd: z.int().positive(),
    isHeld: z.boolean(),
    /** `null` while nothing is held, and for a hold that is paid in full. */
    expiresAt: z.iso.datetime().nullable(),
    externalReference: z.string(),
  }),
);

/** Real money arrived that the hold cannot take; staff compare it with the bank and give it back. */
export const reservationPaymentUnallocatedEvent = defineEvent(
  'reservations.PaymentUnallocated.v1',
  hold.extend({ amountVnd: z.int().positive(), externalReference: z.string() }),
);

/** The goods are only held for `days` more days unless the rest is paid. */
export const reservationDeadlineNearEvent = defineEvent(
  'reservations.DeadlineNear.v1',
  hold.extend({
    days: z.union([z.literal(1), z.literal(3)]),
    expiresAt: z.iso.datetime(),
    remainingVnd: z.int().positive(),
  }),
);
