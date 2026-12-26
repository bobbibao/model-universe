/** Points for a review of a received product: more when it shows the model in photos or video. */
export const REVIEW_POINTS = 15;
export const REVIEW_WITH_MEDIA_POINTS = 40;

export const reviewPoints = (hasMedia: boolean): number => (hasMedia ? REVIEW_WITH_MEDIA_POINTS : REVIEW_POINTS);

/** Received goods can be reviewed for this many days. */
export const REVIEW_WINDOW_DAYS = 14;
const WINDOW_MS = REVIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/** The earliest delivery that can still be reviewed. */
export const reviewWindowStart = (now: Date): Date => new Date(now.getTime() - WINDOW_MS);
export const reviewDeadline = (deliveredAt: Date): Date => new Date(deliveredAt.getTime() + WINDOW_MS);
