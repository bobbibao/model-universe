import type { paths } from '@mu/api-client';
import { cache } from 'react';
import { bodyOf, publicShopApi } from '@/lib/shop-api';

type AnswerOf<TPath extends keyof paths> = paths[TPath] extends {
  get: { responses: { 200: { content: { 'application/json': infer TBody } } } };
}
  ? TBody
  : never;

export type PublicCategory = AnswerOf<'/api/v1/categories'>[number];
export type ProductList = AnswerOf<'/api/v1/products'>;
export type ProductCardView = ProductList['items'][number];
export type ProductPageView = AnswerOf<'/api/v1/products/{key}'>;
export type ProductUnitView = ProductPageView['products'][number];
export type ProductListQuery = NonNullable<paths['/api/v1/products']['get']['parameters']['query']>;

export interface IFilterChoices extends AnswerOf<'/api/v1/products/filters'> {
  readonly conditionTypes: AnswerOf<'/api/v1/condition-types'>;
}

/** A category worth indexing: it has products and is not an internal ("[DEV] ...") one. */
export const isIndexableCategory = ({ name, productCount }: PublicCategory): boolean =>
  productCount > 0 && !name.trim().startsWith('[');

/** Once per request, however many parts of the page ask. */
export const getPublicCategories = cache(async (): Promise<readonly PublicCategory[]> =>
  bodyOf(await publicShopApi().GET('/api/v1/categories')),
);

export const findPublicCategory = async (slug: string): Promise<PublicCategory | undefined> =>
  (await getPublicCategories()).find((category) => category.slug === slug);

/** A filter the API refuses, such as a condition that no longer exists in an old link, finds nothing. */
export const listProducts = async (query: ProductListQuery): Promise<ProductList> => {
  const answer = await publicShopApi().GET('/api/v1/products', { params: { query } });
  if (answer.response.status === 400) return { items: [], page: 1, perPage: query.perPage ?? 1, total: 0 };
  return bodyOf(answer);
};

const PAGE_OF_ALL = 100;

/** The whole catalog, for the sitemap and for links to products that were renamed. */
export const listAllProducts = async (): Promise<readonly ProductCardView[]> => {
  const pageOf = (page: number) => listProducts({ page, perPage: PAGE_OF_ALL, sort: 'name' });
  const first = await pageOf(1);
  const pages = Math.ceil(first.total / PAGE_OF_ALL);
  const products = [...first.items];
  for (let page = 2; page <= pages; page += 1) products.push(...(await pageOf(page)).items);
  return products;
};

/** By slug, id or public UUID; `null` when the shop does not sell it. */
export const getPublicProduct = cache(async (key: string): Promise<ProductPageView | null> => {
  const answer = await publicShopApi().GET('/api/v1/products/{key}', { params: { path: { key } } });
  // 400: not even the shape of a key.
  if (answer.response.status === 404 || answer.response.status === 400) return null;
  return bodyOf(answer);
});

export const listRelatedProducts = async (key: string): Promise<readonly ProductCardView[]> =>
  bodyOf(await publicShopApi().GET('/api/v1/products/{key}/related', { params: { path: { key } } })).map(
    ({ product }) => product,
  );

export const getFilterChoices = async (): Promise<IFilterChoices> => {
  const api = publicShopApi();
  const [choices, types] = await Promise.all([api.GET('/api/v1/products/filters'), api.GET('/api/v1/condition-types')]);
  return { ...bodyOf(choices), conditionTypes: bodyOf(types).filter(({ isActive }) => isActive) };
};

const FEATURED = 8;

/** What staff chose to feature first; best sellers in stock fill the rest. */
export const listFeaturedProducts = async (): Promise<readonly ProductCardView[]> => {
  const [{ items: featured }, { items: sellers }] = await Promise.all([
    listProducts({ isFeatured: 'true', sort: 'newest', perPage: FEATURED }),
    listProducts({ isInStock: 'true', sort: 'best_selling', perPage: FEATURED * 2 }),
  ]);
  const ids = new Set(featured.map(({ id }) => id));
  return [...featured, ...sellers.filter(({ id }) => !ids.has(id))].slice(0, FEATURED);
};

/** Until the server has a public list of sale events: the best sellers in stock that cost less today. */
export const listDiscountedProducts = async (): Promise<readonly ProductCardView[]> => {
  const { items } = await listProducts({ isInStock: 'true', sort: 'best_selling', perPage: PAGE_OF_ALL });
  return items.filter(({ listPriceVnd, salePriceVnd }) => salePriceVnd < listPriceVnd);
};
