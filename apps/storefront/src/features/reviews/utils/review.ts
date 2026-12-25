import type { AnswerOf } from '@/lib/api/api-answer';

export type ProductReviews = AnswerOf<'/api/v1/products/{productId}/reviews'>;
export type ProductReview = ProductReviews['items'][number];
export type ReviewMedia = ProductReview['media'][number];
export type PendingReview = AnswerOf<'/api/v1/reviews/pending'>[number];
export type OwnReview = AnswerOf<'/api/v1/reviews/mine'>[number];
export type LatestReview = AnswerOf<'/api/v1/reviews/latest'>[number];

export const REVIEWS_PER_PAGE = 5;
export const STARS = [5, 4, 3, 2, 1] as const;
export type Stars = (typeof STARS)[number];

/** A review keeps these words in Vietnamese, whatever language its page had. */
const QUICK_TAGS = {
  quality: 'Chất lượng tuyệt vời',
  packing: 'Đóng gói rất cẩn thận',
  genuine: 'Mô hình sắc nét chính hãng',
  delivery: 'Giao hàng siêu nhanh',
  service: 'Phục vụ chu đáo',
  described: 'Đúng như mô tả',
  value: 'Rất đáng tiền',
} as const;
type QuickTag = keyof typeof QUICK_TAGS;
export const QUICK_TAG_KEYS = Object.keys(QUICK_TAGS) as readonly QuickTag[];

export const tagWords = (key: QuickTag): string => QUICK_TAGS[key];
/** `undefined` for words that are not one of the quick tags. */
export const quickTagOf = (words: string): QuickTag | undefined =>
  QUICK_TAG_KEYS.find((key) => QUICK_TAGS[key] === words);
