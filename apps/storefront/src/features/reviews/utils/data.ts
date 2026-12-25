import { bodyOf, publicShopApi } from '@/lib/api/shop-api';
import { type LatestReview, type ProductReviews, REVIEWS_PER_PAGE } from './review';

/** The latest reviews of a model; any condition of it will do as the id. */
export const getProductReviews = async (productId: number): Promise<ProductReviews> =>
  bodyOf(
    await publicShopApi().GET('/api/v1/products/{productId}/reviews', {
      params: { path: { productId }, query: { perPage: REVIEWS_PER_PAGE } },
    }),
  );

const LATEST = 8;

export const listLatestReviews = async (): Promise<readonly LatestReview[]> =>
  bodyOf(await publicShopApi().GET('/api/v1/reviews/latest', { params: { query: { limit: LATEST } } }));
