import type { SortState } from '@/shared/types/pagination';

// The filters of the admin product list, kept in its address: the browser's back button, a reload and the editor's exit
// all return to the same list.
export interface ProductListState {
  search: string;
  status: string[];
  stock: string[];
  page: number;
  sort: SortState;
}
export const PRODUCT_LIST_PATH = '/admin/products';
export const DEFAULT_SORT: SortState = { key: 'id', direction: 'desc' };
const LAST_LIST_KEY = 'mu-admin-product-list';
const SCROLL_KEY = 'mu-admin-product-list-scroll';
const SIZE_KEY = 'mu-admin-product-list-size';

export const readListState = (query: string): ProductListState => {
  const params = new URLSearchParams(query);
  const page = Number(params.get('page'));
  const direction = params.get('direction');
  return {
    search: params.get('q') ?? '',
    status: params.getAll('status'),
    stock: params.getAll('stock').filter((value) => /^\d+$/.test(value)),
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    sort: {
      key: params.get('sort') || DEFAULT_SORT.key,
      direction: direction === 'asc' || direction === 'desc' ? direction : DEFAULT_SORT.direction,
    },
  };
};

// Only what differs from the plain list, so the plain list keeps its plain address.
export const listQuery = ({ search, status, stock, page, sort }: ProductListState): string => {
  const params = new URLSearchParams();
  if (search) params.set('q', search);
  for (const value of status) params.append('status', value);
  for (const value of stock) params.append('stock', value);
  if (sort.key !== DEFAULT_SORT.key || sort.direction !== DEFAULT_SORT.direction) {
    params.set('sort', sort.key);
    params.set('direction', sort.direction);
  }
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query && `?${query}`;
};

// Storage may be disabled: the list then opens from the start, as before.
const read = (storage: () => Storage, key: string) => {
  try {
    return storage().getItem(key) ?? '';
  } catch {
    return '';
  }
};
const write = (storage: () => Storage, key: string, value: string) => {
  try {
    storage().setItem(key, value);
  } catch {
    /* Nothing to remember. */
  }
};
const session = () => window.sessionStorage;
const local = () => window.localStorage;

export const rememberList = (query: string) => write(session, LAST_LIST_KEY, query);
// Where the editor returns to: the list as it was last seen in this tab.
export const lastListPath = () => {
  const query = read(session, LAST_LIST_KEY);
  return `${PRODUCT_LIST_PATH}${query.startsWith('?') ? query : ''}`;
};

export const rememberScroll = (query: string, top: number) =>
  write(session, SCROLL_KEY, JSON.stringify({ query, top: Math.round(top) }));
// Read once: only the return from a product goes back to its row.
export const takeScroll = (query: string): number => {
  try {
    const saved = JSON.parse(read(session, SCROLL_KEY) || 'null');
    write(session, SCROLL_KEY, '');
    return saved?.query === query && Number(saved.top) > 0 ? Number(saved.top) : 0;
  } catch {
    return 0;
  }
};

// Rows on one screen: as many as fit, or a fixed number to scroll through ('all' is the most the server sends).
export const MAX_LIST_ROWS = 500;
export const LIST_SIZES = { fit: 0, '50': 50, '100': 100, all: MAX_LIST_ROWS } as const;
export type ListSize = keyof typeof LIST_SIZES;
export const rememberedSize = (): ListSize => {
  const saved = read(local, SIZE_KEY);
  return Object.hasOwn(LIST_SIZES, saved) ? (saved as ListSize) : 'fit';
};
export const rememberSize = (size: ListSize) => write(local, SIZE_KEY, size);
