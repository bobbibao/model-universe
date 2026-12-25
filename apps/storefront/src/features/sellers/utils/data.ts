import type { AnswerOf } from '@/lib/api/api-answer';
import { bodyOf, publicShopApi } from '@/lib/api/shop-api';

export type Seller = AnswerOf<'/api/v1/sellers/{partnerId}'>;

/** `null` for a partner the shop has not verified, or not yet. */
export const getSeller = async (partnerId: number): Promise<Seller | null> => {
  const answer = await publicShopApi().GET('/api/v1/sellers/{partnerId}', { params: { path: { partnerId } } });
  return answer.response.status === 404 ? null : bodyOf(answer);
};
