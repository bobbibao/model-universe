// Loyalty points for reviewing a product the customer received: more when the review shows the model in real photos
// or video. The server awards these amounts (LoyaltyService.awardReviewPoints); the storefront only quotes them.
export const REVIEW_POINTS = { plain: 15, withMedia: 40 } as const;

export const reviewPoints = (hasMedia: boolean): number => (hasMedia ? REVIEW_POINTS.withMedia : REVIEW_POINTS.plain);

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
}
