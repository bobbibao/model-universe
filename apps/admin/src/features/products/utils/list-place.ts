import type { To } from 'react-router';

const LIST_PATH = '/products';
const SEARCH_KEY = 'admin-products:search';
const SCROLL_KEY = 'admin-products:scroll';
const SIZE_KEY = 'admin-products:rows';

/** As many as the server sends on one page and takes in one change. */
export const MAX_SHELF_ROWS = 500;
export const LIST_SIZES = [
  { value: 'fit', label: 'Vừa màn hình', rows: undefined },
  { value: '50', label: '50 dòng', rows: 50 },
  { value: '100', label: '100 dòng', rows: 100 },
  { value: 'all', label: 'Tất cả', rows: MAX_SHELF_ROWS },
] as const;
export type ListSize = (typeof LIST_SIZES)[number]['value'];

export const toListSize = (value: string | null): ListSize =>
  LIST_SIZES.find((size) => size.value === value)?.value ?? 'fit';

/** Storage may be switched off: the list then opens from its start. */
const read = (storage: () => Storage, key: string): string | null => {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
};
const write = (storage: () => Storage, key: string, value: string): void => {
  try {
    storage().setItem(key, value);
  } catch {
    // Nothing is remembered.
  }
};
const ofTab = () => globalThis.sessionStorage;
const ofBrowser = () => globalThis.localStorage;

export const rememberedSize = (): ListSize => toListSize(read(ofBrowser, SIZE_KEY));
export const rememberSize = (size: ListSize): void => {
  write(ofBrowser, SIZE_KEY, size);
};

export const rememberList = (search: string): void => {
  write(ofTab, SEARCH_KEY, search);
};
/** The list as this tab last showed it, for the way out of a product. */
export const lastList = (): To => ({ pathname: LIST_PATH, search: read(ofTab, SEARCH_KEY) ?? '' });

const RETURNING = 'isReturning';
/** Tells the list to go back to the row, which the menu does not. */
export const RETURN_STATE = { [RETURNING]: true } as const;
export const isReturn = (state: unknown): boolean => typeof state === 'object' && state !== null && RETURNING in state;

export interface IScrollPlace {
  /** Within the table, which scrolls by itself at a desk. */
  readonly table: number;
  /** Of the page, which scrolls on a phone. */
  readonly page: number;
}

export const rememberScroll = (search: string, { table, page }: IScrollPlace): void => {
  write(ofTab, SCROLL_KEY, [table, page, search].join(' '));
};
export const lastScroll = (search: string): IScrollPlace | undefined => {
  const [table, page, ...rest] = read(ofTab, SCROLL_KEY)?.split(' ') ?? [];
  if (rest.join(' ') !== search || !(Number(table) > 0 || Number(page) > 0)) return undefined;
  return { table: Number(table), page: Number(page) };
};
