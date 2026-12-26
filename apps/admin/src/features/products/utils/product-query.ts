import type { operations } from '@mu/api-client';
import type { IDataTableSortState } from '@mu/ui';
import { FIGURES_PX, rowsInWindow } from '../../../lib/utils/list-size';

type ListQuery = NonNullable<operations['ProductShelfController_list_v1']['parameters']['query']>;
type SortKey = NonNullable<ListQuery['sort']>;
type State = Extract<ListQuery['state'], string>;

const SORT_KEYS: readonly SortKey[] = ['id', 'name', 'listPriceVnd', 'stock', 'sold', 'createdAt', 'receivedAt'];

export const STATE_OPTIONS: readonly { readonly value: State; readonly label: string }[] = [
  { value: 'active', label: 'Đang bán' },
  { value: 'archived', label: 'Tạm ngưng' },
  { value: 'review', label: 'Chờ duyệt' },
  { value: 'featured', label: 'Nổi bật' },
  { value: 'held', label: 'Tạm giữ kiểm tra' },
  { value: 'unplaced', label: 'Chưa xếp loại' },
];

export interface IProductQuery {
  readonly page: number;
  readonly q: string;
  readonly categoryId: number | undefined;
  readonly state: State | undefined;
  readonly stock: number | undefined;
  readonly sort: SortKey;
  readonly direction: 'asc' | 'desc';
}

const wholeNumber = (value: string | null): number | undefined =>
  value !== null && /^\d{1,9}$/.test(value) ? Number(value) : undefined;

/** The list as its address says; what the address has wrong is left out. */
export const readProductQuery = (search: URLSearchParams): IProductQuery => ({
  page: Math.max(1, wholeNumber(search.get('page')) ?? 1),
  q: search.get('q')?.trim() ?? '',
  categoryId: wholeNumber(search.get('category')),
  state: STATE_OPTIONS.find(({ value }) => value === search.get('state'))?.value,
  stock: wholeNumber(search.get('stock')),
  sort: SORT_KEYS.find((key) => key === search.get('sort')) ?? 'createdAt',
  direction: search.get('direction') === 'asc' ? 'asc' : 'desc',
});

/** The address of a list; a page number only holds for the filters it was reached with. */
export const productSearch = ({
  page,
  q,
  categoryId,
  state,
  stock,
  sort,
  direction,
}: IProductQuery): Record<string, string> => ({
  ...(q && { q }),
  ...(categoryId !== undefined && { category: String(categoryId) }),
  ...(state && { state }),
  ...(stock !== undefined && { stock: String(stock) }),
  ...((sort !== 'createdAt' || direction !== 'desc') && { sort, direction }),
  ...(page > 1 && { page: String(page) }),
});

export const requestOf = ({ page, q, categoryId, state, stock, sort, direction }: IProductQuery): ListQuery => ({
  page,
  perPage: rowsInWindow(FIGURES_PX),
  sort,
  direction,
  ...(q && { q }),
  ...(categoryId !== undefined && { categoryId }),
  ...(state && { state: [state] }),
  ...(stock !== undefined && { stock: [stock] }),
});

export const toSortState = ({ sort, direction }: IProductQuery): IDataTableSortState => ({ key: sort, direction });

export const isSortKey = (key: string): key is SortKey => SORT_KEYS.some((sortKey) => sortKey === key);
