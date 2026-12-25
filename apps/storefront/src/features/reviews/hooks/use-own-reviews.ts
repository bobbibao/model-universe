'use client';

import { useRequest } from '@/features/requests/hooks/use-request';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { OwnReview, PendingReview } from '../utils/review';

interface IOwnReviews {
  readonly pending: readonly PendingReview[];
  readonly posted: readonly OwnReview[];
}

const ask = async (): Promise<IOwnReviews> => {
  const [pending, posted] = await Promise.all([
    answerOf(visitorApi().GET('/api/v1/reviews/pending')),
    answerOf(visitorApi().GET('/api/v1/reviews/mine')),
  ]);
  return { pending, posted };
};

/** What the signed-in customer can still review, and what they wrote. */
export const useOwnReviews = () => {
  const { request: reviews, error, reload } = useRequest(ask);
  return { reviews, error, reload };
};
