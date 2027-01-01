import { type PageSearchParams, readChoices, toQueryString } from '@/lib/utils/search-params';
import type { ProductListQuery } from './data';

type AssemblyState = 'assembled' | 'painted' | 'partially_assembled' | 'unassembled';

/** The field that the magnifier of the header leads to. */
export const SEARCH_FIELD_ID = 'filter-q';

export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'name', 'best_selling', 'rating'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];
export const ASSEMBLY_STATES: readonly AssemblyState[] = ['unassembled', 'partially_assembled', 'assembled', 'painted'];

const DEFAULT_SORT: ProductSort = 'newest';
export const PRODUCTS_PER_PAGE = 12;

/** The filters of the catalog. The address of the page is where they are kept, in the names today's links use. */
export interface ICatalogSearch {
  readonly q: string;
  readonly category: string;
  readonly brand: readonly string[];
  readonly scale: readonly string[];
  readonly condition: readonly string[];
  readonly conditionNodeIds: readonly number[];
  readonly assemblyState: readonly AssemblyState[];
  readonly minPrice: number | undefined;
  readonly maxPrice: number | undefined;
  readonly inStock: boolean;
  readonly isOutletOnly: boolean;
  readonly sort: ProductSort;
  readonly page: number;
}

/** Reads the address leniently: a value nobody can choose is left out. */
export const parseCatalogSearch = (params: PageSearchParams, categorySlug = ''): ICatalogSearch => {
  const { listOf, textOf, integerOf, ...priceAndPage } = readChoices(params);
  return {
    q: textOf('q'),
    category: categorySlug || textOf('category'),
    brand: listOf('brand'),
    scale: listOf('scale'),
    condition: listOf('condition'),
    conditionNodeIds: listOf('conditionNodeIds').flatMap((text) => integerOf(text, 1) ?? []),
    assemblyState: ASSEMBLY_STATES.filter((state) => listOf('assemblyState').includes(state)),
    inStock: textOf('inStock') === 'true',
    isOutletOnly: textOf('channel') === 'outlet',
    sort: PRODUCT_SORTS.find((sort) => sort === textOf('sort')) ?? DEFAULT_SORT,
    ...priceAndPage,
  };
};

export const toProductListQuery = (search: ICatalogSearch, perPage = PRODUCTS_PER_PAGE): ProductListQuery => ({
  page: search.page,
  perPage,
  sort: search.sort,
  brandName: [...search.brand],
  scale: [...search.scale],
  conditionType: [...search.condition],
  conditionNodeId: [...search.conditionNodeIds],
  assemblyState: [...search.assemblyState],
  ...(search.q && { q: search.q }),
  ...(search.category && { category: search.category }),
  ...(search.minPrice !== undefined && { minListPriceVnd: search.minPrice }),
  ...(search.maxPrice !== undefined && { maxListPriceVnd: search.maxPrice }),
  ...(search.inStock && { isInStock: 'true' }),
  ...(search.isOutletOnly && { salesChannel: 'outlet' }),
});

/** The query of the address, without what is the default. The category is in the path. */
export const catalogQueryString = (search: ICatalogSearch): string =>
  toQueryString({
    q: search.q,
    brand: search.brand,
    scale: search.scale,
    condition: search.condition,
    conditionNodeIds: search.conditionNodeIds,
    assemblyState: search.assemblyState,
    minPrice: search.minPrice === 0 ? undefined : search.minPrice,
    maxPrice: search.maxPrice,
    inStock: search.inStock,
    channel: search.isOutletOnly ? 'outlet' : '',
    sort: search.sort === DEFAULT_SORT ? '' : search.sort,
    page: search.page > 1 ? search.page : undefined,
  });

/** Each category has a page of its own. */
export const catalogAddress = (search: ICatalogSearch): string => {
  const path = search.category ? `/cua-hang/${encodeURIComponent(search.category)}` : '/cua-hang';
  const query = catalogQueryString(search);
  return query ? `${path}?${query}` : path;
};
