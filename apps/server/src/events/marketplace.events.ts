import { z } from 'zod';
import { defineEvent } from './define-event.js';

const id = z.int().positive();
const vnd = z.int().positive();

/** A profile waits for an admin: a new application or another payout account. */
export const partnerReviewRequestedEvent = defineEvent(
  'marketplace.PartnerReviewRequested.v1',
  z.object({ partnerId: id, version: id, subject: z.enum(['application', 'bank_change']) }),
);

/** An admin decided about a profile; the seller hears it with the reason. */
export const partnerDecidedEvent = defineEvent(
  'marketplace.PartnerDecided.v1',
  z.object({
    partnerId: id,
    sellerUserId: id,
    version: id,
    decision: z.enum([
      'request_changes',
      'verify',
      'reject',
      'restrict',
      'suspend',
      'restore',
      'close',
      'verify_bank_change',
      'reject_bank_change',
    ]),
    status: z.string(),
    reason: z.string(),
  }),
);

const listing = z.object({ listingId: id, partnerId: id, version: id, name: z.string() });

export const listingSubmittedEvent = defineEvent('marketplace.ListingSubmitted.v1', listing.extend({ priceVnd: vnd }));

/** An admin decided about a listing; the seller hears it with the reason. */
export const listingModeratedEvent = defineEvent(
  'marketplace.ListingModerated.v1',
  listing.extend({ sellerUserId: id, decision: z.enum(['approve', 'reject', 'publish', 'hide']), reason: z.string() }),
);

/** The seller took a listing back while its guarantee is open: staff settle the deposit. */
export const listingWithdrawnEvent = defineEvent('marketplace.ListingWithdrawn.v1', listing);

const guarantee = z.object({ guaranteeId: id, listingId: id, sellerUserId: id, amountVnd: vnd });

/** The seller accepted the terms; staff watch the bank for a transfer with this memo. */
export const guaranteeAcceptedEvent = defineEvent(
  'marketplace.GuaranteeAccepted.v1',
  guarantee.extend({ transferMemo: z.string() }),
);

/** The money of a guarantee arrived or went back, as staff saw it on the bank statement. */
export const guaranteeTransferRecordedEvent = defineEvent(
  'marketplace.GuaranteeTransferRecorded.v1',
  guarantee.extend({ kind: z.enum(['receipt', 'refund']), externalReference: z.string() }),
);
