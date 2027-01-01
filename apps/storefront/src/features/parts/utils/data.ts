import type { paths } from '@mu/api-client';
import { cache } from 'react';
import type { AnswerOf } from '@/lib/api/api-answer';
import { bodyOf, publicShopApi } from '@/lib/api/shop-api';

export type PartList = AnswerOf<'/api/v1/parts'>;
export type PartCardView = PartList['items'][number];
export type PartView = AnswerOf<'/api/v1/parts/{key}'>;
export type PartFilterChoices = AnswerOf<'/api/v1/parts/filters'>;
export type PartSuggestions = AnswerOf<'/api/v1/parts/suggestions'>;
export type PartListQuery = NonNullable<paths['/api/v1/parts']['get']['parameters']['query']>;

export const listParts = async (query: PartListQuery): Promise<PartList> =>
  bodyOf(await publicShopApi().GET('/api/v1/parts', { params: { query } }));

const PAGE_OF_ALL = 100;

/** Every part on sale, for the sitemap. */
export const listAllParts = async (): Promise<readonly PartCardView[]> => {
  const pageOf = (page: number) => listParts({ page, perPage: PAGE_OF_ALL, sort: 'name' });
  const first = await pageOf(1);
  const parts = [...first.items];
  for (let page = 2; page <= Math.ceil(first.total / PAGE_OF_ALL); page += 1) parts.push(...(await pageOf(page)).items);
  return parts;
};

/** By slug or id; `null` when the shop does not sell it. Once per request, however many parts of the page ask. */
export const getPart = cache(async (key: string): Promise<PartView | null> => {
  const answer = await publicShopApi().GET('/api/v1/parts/{key}', { params: { path: { key } } });
  // 400: not even the shape of a key.
  if (answer.response.status === 404 || answer.response.status === 400) return null;
  return bodyOf(answer);
});

export const getPartFilterChoices = cache(async (): Promise<PartFilterChoices> =>
  bodyOf(await publicShopApi().GET('/api/v1/parts/filters')),
);
