import type { paths } from '@mu/api-client';
import { cache } from 'react';
import type { AnswerOf } from '@/lib/api/api-answer';
import { bodyOf, publicShopApi } from '@/lib/api/shop-api';

export type PublicCategory = AnswerOf<'/api/v1/categories'>[number];
export type ProductList = AnswerOf<'/api/v1/products'>;
export type ProductCardView = ProductList['items'][number];
export type ProductPageView = AnswerOf<'/api/v1/products/{key}'>;
export type ProductUnitView = ProductPageView['products'][number];
export type ProductGiftView = AnswerOf<'/api/v1/gifts'>[number];
export type ProductListQuery = NonNullable<paths['/api/v1/products']['get']['parameters']['query']>;

export interface IFilterChoices extends AnswerOf<'/api/v1/products/filters'> {
  readonly conditionTypes: AnswerOf<'/api/v1/condition-types'>;
  /** What can be wrong with a used one, as a tree. */
  readonly conditionNodes: AnswerOf<'/api/v1/condition-nodes'>;
}

export const EMPTY_FILTER_CHOICES: IFilterChoices = {
  brandNames: [],
  scales: [],
  minListPriceVnd: 0,
  maxListPriceVnd: 0,
  conditionTypes: [],
  conditionNodes: [],
};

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
  if (pages <= 1) return first.items;
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, index) => pageOf(index + 2)));
  return [...first.items, ...rest.flatMap(({ items }) => items)];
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

/** Free gifts that can come with a product now, and from which order amount on. */
export const listProductGifts = cache(async (productId: number): Promise<readonly ProductGiftView[]> => {
  const gifts = bodyOf(await publicShopApi().GET('/api/v1/gifts', { params: { query: { productId } } }));
  return Array.isArray(gifts) ? gifts : [];
});

export const getProductFilters = async (): Promise<AnswerOf<'/api/v1/products/filters'>> =>
  bodyOf(await publicShopApi().GET('/api/v1/products/filters'));

export const getFilterChoices = async (): Promise<IFilterChoices> => {
  const api = publicShopApi();
  const [choices, types, nodes] = await Promise.all([
    getProductFilters(),
    api.GET('/api/v1/condition-types'),
    api.GET('/api/v1/condition-nodes'),
  ]);
  return { ...choices, conditionTypes: bodyOf(types), conditionNodes: bodyOf(nodes) };
};

export const FEATURED_PRODUCT_COUNT = 8;

/** Staff picks first, filled up to the featured slot count with in-stock best sellers without duplicates. */
export const mergeFeaturedProducts = (
  featured: readonly ProductCardView[],
  sellers: readonly ProductCardView[],
): readonly ProductCardView[] => {
  const ids = new Set(featured.map(({ id }) => id));
  return [...featured, ...sellers.filter(({ id }) => !ids.has(id))].slice(0, FEATURED_PRODUCT_COUNT);
};

/** What staff chose to feature first; best sellers in stock fill the rest. */
export const listFeaturedProducts = async (): Promise<readonly ProductCardView[]> => {
  const [{ items: featured }, { items: sellers }] = await Promise.all([
    listProducts({ isFeatured: 'true', sort: 'newest', perPage: FEATURED_PRODUCT_COUNT }),
    listProducts({ isInStock: 'true', sort: 'best_selling', perPage: FEATURED_PRODUCT_COUNT * 2 }),
  ]);
  return mergeFeaturedProducts(featured, sellers);
};
