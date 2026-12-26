import type { operations } from '@mu/api-client';
import type { IDataTableSortState } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { rowsInWindow } from '../../../lib/utils/list-size';

type ListQuery = NonNullable<operations['SupplierController_list_v1']['parameters']['query']>;
type ListResponse = operations['SupplierController_list_v1']['responses'][200]['content']['application/json'];

export type Supplier = ListResponse['items'][number];
export type SupplierSortKey = NonNullable<ListQuery['sort']>;
export type SupplierStatusFilter = NonNullable<ListQuery['status']>;

const SORT_KEYS: readonly SupplierSortKey[] = ['id', 'name', 'contactName', 'createdAt'];

export const STATUS_OPTIONS: readonly { readonly value: SupplierStatusFilter; readonly label: string }[] = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'active', label: 'Đang hợp tác' },
  { value: 'inactive', label: 'Ngừng hợp tác' },
];

export interface ISupplierQuery {
  readonly page: number;
  readonly q: string;
  readonly status: SupplierStatusFilter;
  readonly sort: SupplierSortKey;
  readonly direction: 'asc' | 'desc';
}

const wholeNumber = (value: string | null): number | undefined =>
  value !== null && /^\d{1,9}$/.test(value) ? Number(value) : undefined;

const readSupplierQuery = (search: URLSearchParams): ISupplierQuery => ({
  page: Math.max(1, wholeNumber(search.get('page')) ?? 1),
  q: search.get('q')?.trim() ?? '',
  status: STATUS_OPTIONS.find(({ value }) => value === search.get('status'))?.value ?? 'all',
  sort: SORT_KEYS.find((key) => key === search.get('sort')) ?? 'id',
  direction: search.get('direction') === 'desc' ? 'desc' : 'asc',
});

export const supplierSearch = ({ page, q, status, sort, direction }: ISupplierQuery): Record<string, string> => ({
  ...(q && { q }),
  ...(status !== 'all' && { status }),
  ...((sort !== 'id' || direction !== 'asc') && { sort, direction }),
  ...(page > 1 && { page: String(page) }),
});

const requestOf = ({ page, q, status, sort, direction }: ISupplierQuery): ListQuery => ({
  page,
  perPage: rowsInWindow(),
  sort,
  direction,
  status,
  ...(q && { q }),
});

export const toSortState = ({ sort, direction }: ISupplierQuery): IDataTableSortState => ({ key: sort, direction });

export const isSortKey = (key: string): key is SupplierSortKey => SORT_KEYS.some((sortKey) => sortKey === key);

export const loadSuppliers = async (requestUrl: string) => {
  const query = readSupplierQuery(new URL(requestUrl).searchParams);
  const suppliers = bodyOf(await shopApi.GET('/api/v1/admin/suppliers', { params: { query: requestOf(query) } }));
  return { query, suppliers };
};
