import type { operations } from '@mu/api-client';
import type { IDataTableSortState } from '@mu/ui';
import { rowsInWindow } from '../../../lib/utils/list-size';
import { type ShownStatus, STATUSES } from './part';

type ListQuery = NonNullable<operations['AdminPartsController_list_v1']['parameters']['query']>;
type Sort = NonNullable<ListQuery['sort']>;

/** The columns of the table that sort the list, with both directions. */
const SORTS: Readonly<Record<string, Readonly<Record<'asc' | 'desc', Sort>>>> = {
  name: { asc: 'name', desc: 'name' },
  listPriceVnd: { asc: 'price_asc', desc: 'price_desc' },
  stock: { asc: 'stock_asc', desc: 'stock_desc' },
};

export interface IPartQuery {
  readonly page: number;
  readonly q: string;
  readonly categoryId: number | undefined;
  readonly conditionId: number | undefined;
  readonly status: ShownStatus | undefined;
  readonly sort: Sort;
}

const wholeNumber = (value: string | null): number | undefined =>
  value !== null && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : undefined;

/** The list as its address says; what the address has wrong is left out. */
export const readPartQuery = (search: URLSearchParams): IPartQuery => ({
  page: wholeNumber(search.get('page')) ?? 1,
  q: search.get('q')?.trim() ?? '',
  categoryId: wholeNumber(search.get('category')),
  conditionId: wholeNumber(search.get('condition')),
  status: (Object.keys(STATUSES) as ShownStatus[]).find((status) => status === search.get('status')),
  sort:
    Object.values(SORTS)
      .flatMap(({ asc, desc }) => [asc, desc])
      .find((sort) => sort === search.get('sort')) ?? 'newest',
});

export const partSearch = ({ page, q, categoryId, conditionId, status, sort }: IPartQuery): Record<string, string> => ({
  ...(q && { q }),
  ...(categoryId !== undefined && { category: String(categoryId) }),
  ...(conditionId !== undefined && { condition: String(conditionId) }),
  ...(status && { status }),
  ...(sort !== 'newest' && { sort }),
  ...(page > 1 && { page: String(page) }),
});

export const requestOf = ({ page, q, categoryId, conditionId, status, sort }: IPartQuery): ListQuery => ({
  page,
  perPage: rowsInWindow(),
  sort,
  ...(q && { q }),
  ...(categoryId !== undefined && { categoryId: [categoryId] }),
  ...(conditionId !== undefined && { conditionId: [conditionId] }),
  ...(status && { status: [status] }),
});

export const toSortState = (sort: Sort): IDataTableSortState | undefined => {
  const [key, directions] = Object.entries(SORTS).find(([, { asc, desc }]) => sort === asc || sort === desc) ?? [];
  return key && directions ? { key, direction: directions.asc === sort ? 'asc' : 'desc' } : undefined;
};

export const sortOf = ({ key, direction }: IDataTableSortState): Sort => SORTS[key]?.[direction] ?? 'newest';
