import type { paths } from '@mu/api-client';
import { cache } from 'react';
import { bodyOf, publicShopApi } from '@/lib/api/shop-api';

type SaleEventAnswers = paths['/api/v1/sales/{eventId}']['get']['responses'];
export type SaleEvent = SaleEventAnswers[200]['content']['application/json'];

/** The sales that run now. */
export const listSaleEvents = async (): Promise<readonly SaleEvent[]> =>
  bodyOf(await publicShopApi().GET('/api/v1/sales'));

/** Upcoming, running or ended; `null` when there was never such a sale. */
export const getSaleEvent = cache(async (id: string): Promise<SaleEvent | null> => {
  if (!/^[1-9]\d{0,9}$/.test(id)) return null;
  const answer = await publicShopApi().GET('/api/v1/sales/{eventId}', { params: { path: { eventId: Number(id) } } });
  // 400: a number no sale can have.
  if (answer.response.status === 404 || answer.response.status === 400) return null;
  return bodyOf(answer);
});
