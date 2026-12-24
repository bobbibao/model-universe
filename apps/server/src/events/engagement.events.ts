import { z } from 'zod';
import { defineEvent } from './define-event.js';

const id = z.int().positive();

/** Somebody wrote to the shop. The words and the address stay in the message; staff read them in the admin site. */
export const contactReceivedEvent = defineEvent(
  'engagement.ContactReceived.v1',
  z.object({ messageId: id, senderName: z.string() }),
);

/** Goods a customer waited for are on sale again. Nothing is kept for the customer. */
export const productRestockedEvent = defineEvent(
  'engagement.ProductRestocked.v1',
  z.object({
    subscriptionId: id,
    /** Goes up each time the customer waits again. */
    cycle: id,
    userId: id,
    productId: id,
    productName: z.string(),
    slug: z.string(),
    stock: id,
  }),
);

/** A customer reviewed goods they received. Everybody can read it. */
export const reviewPostedEvent = defineEvent(
  'engagement.ReviewPosted.v1',
  z.object({
    reviewId: id,
    listingId: id,
    productName: z.string(),
    rating: z.int().min(1).max(5),
    title: z.string(),
    content: z.string().nullable(),
    mediaCount: z.int().min(0),
  }),
);
