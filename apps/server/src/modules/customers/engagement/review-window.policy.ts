/** Received goods can be reviewed for this many days. */
const REVIEW_WINDOW_DAYS = 14;
const WINDOW_MS = REVIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/** The earliest delivery that can still be reviewed. */
export const windowStart = (now: Date): Date => new Date(now.getTime() - WINDOW_MS);
export const reviewDeadline = (deliveredAt: Date): Date => new Date(deliveredAt.getTime() + WINDOW_MS);
