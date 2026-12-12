// Loyalty points for reviewing a product the customer received: more when the review shows the model in real photos
// or video. The server awards these amounts (LoyaltyService.awardReviewPoints); the storefront only quotes them.
export const REVIEW_POINTS = { plain: 15, withMedia: 40 } as const;

export const reviewPoints = (hasMedia: boolean): number => (hasMedia ? REVIEW_POINTS.withMedia : REVIEW_POINTS.plain);

// A received product can be reviewed for this many days after delivery (like large marketplaces); then it closes.
export const REVIEW_WINDOW_DAYS = 14;
const DAY_MS = 86_400_000;
export const reviewDeadline = (deliveredAt: Date | string) =>
  new Date(new Date(deliveredAt).getTime() + REVIEW_WINDOW_DAYS * DAY_MS);
// The earliest delivery that can still be reviewed now.
export const reviewWindowStart = (now = Date.now()) => new Date(now - REVIEW_WINDOW_DAYS * DAY_MS);

// What the customer earned for a review, returned by POST /reviews so the page can celebrate it.
export interface ReviewReward {
  points: number;
  balance: number;
}

// A received product the customer has not reviewed yet (GET /reviews/pending).
export interface PendingReview {
  productId: number;
  // The bought units (any condition) that count as this listing, to match order items.
  productIds: number[];
  productName: string;
  imageUrl: string | null;
  orderId: number;
  deliveredAt: string | null;
  // The last moment it can be reviewed (delivery + REVIEW_WINDOW_DAYS).
  reviewBy: string | null;
}

// One of the customer's own reviews (GET /reviews/mine: the "Đã đánh giá" list).
export interface MyReview {
  id: number;
  productId: number;
  // The bought units (any condition) the review covers, to match order items.
  productIds: number[];
  productName: string;
  productSlug: string | null;
  imageUrl: string | null;
  rating: number;
  title: string;
  content: string | null;
  media: { type: 'image' | 'video'; url: string }[];
  points: number;
  createdAt: string;
}
