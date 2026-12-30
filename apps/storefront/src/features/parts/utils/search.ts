import { type PageSearchParams, readChoices, toQueryString } from '@/lib/utils/search-params';
import type { PartListQuery } from './data';

export const PART_SORTS = ['newest', 'price_asc', 'price_desc', 'name'] as const;
type PartSort = (typeof PART_SORTS)[number];

const DEFAULT_SORT: PartSort = 'newest';
export const PARTS_PER_PAGE = 12;
export const PARTS_PATH = '/do-le';

/** The filters of loose parts, kept in the address of the page. Values of one filter are alternatives. */
export interface IPartSearch {
  readonly q: string;
  /** Slugs. */
  readonly category: readonly string[];
  /** Codes. */
  readonly model: readonly string[];
  readonly brand: readonly string[];
  readonly series: readonly string[];
  readonly scale: readonly string[];
  /** Keys. */
  readonly condition: readonly string[];
  readonly minPrice: number | undefined;
  readonly maxPrice: number | undefined;
  readonly inStock: boolean;
  readonly onSale: boolean;
  readonly sort: PartSort;
  readonly page: number;
}

/** Reads the address leniently: a value nobody can choose is left out. */
export const parsePartSearch = (params: PageSearchParams): IPartSearch => {
  const { listOf, textOf, minPrice, maxPrice, page } = readChoices(params);
  return {
    q: textOf('q'),
    category: listOf('category'),
    model: listOf('model'),
    brand: listOf('brand'),
    series: listOf('series'),
    scale: listOf('scale'),
    condition: listOf('condition'),
    inStock: textOf('inStock') === 'true',
    onSale: textOf('onSale') === 'true',
    sort: PART_SORTS.find((sort) => sort === textOf('sort')) ?? DEFAULT_SORT,
    ...{ minPrice, maxPrice, page },
  };
};

export const NO_FILTERS = parsePartSearch({});

export const toPartListQuery = (search: IPartSearch): PartListQuery => ({
  page: search.page,
  perPage: PARTS_PER_PAGE,
  sort: search.sort,
  category: [...search.category],
  model: [...search.model],
  brandName: [...search.brand],
  series: [...search.series],
  scale: [...search.scale],
  condition: [...search.condition],
  ...(search.q && { q: search.q }),
  ...(search.minPrice !== undefined && { minPriceVnd: search.minPrice }),
  ...(search.maxPrice !== undefined && { maxPriceVnd: search.maxPrice }),
  ...(search.inStock && { isInStock: 'true' }),
  ...(search.onSale && { isOnSale: 'true' }),
});

/** The address of the list, without what is the default. */
export const partsAddress = (search: IPartSearch): string => {
  const { minPrice, sort, page, ...shown } = search;
  const query = toQueryString({
    ...shown,
    minPrice: minPrice === 0 ? undefined : minPrice,
    sort: sort === DEFAULT_SORT ? '' : sort,
    page: page > 1 ? page : undefined,
  });
  return query ? `${PARTS_PATH}?${query}` : PARTS_PATH;
};

export const partPath = (slug: string): string => `${PARTS_PATH}/${slug}`;
/** The list with one filter only. */
export const partsWith = (filter: Partial<IPartSearch>): string => partsAddress({ ...NO_FILTERS, ...filter });
