import type { paths } from '@mu/api-client';
import type { IShopProductCardData } from '@/features/catalog/utils/product-card';
import { visitorApi } from '@/lib/api/visitor-api';

type RecommendationEvent =
  paths['/api/v1/recommendations/events']['post']['requestBody']['content']['application/json'];
export type Surface = NonNullable<RecommendationEvent['surface']>;

/** The names of the shop before, so that what a browser knows goes on. */
const KEYS = {
  browser: 'model-universe.rec-session.v1',
  viewed: 'model-universe.recently-viewed.v1',
  searches: 'model-universe.recent-searches.v1',
} as const;
const BROWSER_KEY = /^[\w-]{8,64}$/;
const MAX_VIEWED = 12;
const MAX_SEARCHES = 8;
const MIN_SEARCH = 2;
const MAX_SEARCH = 80;

/** Without storage nothing is remembered, and the shop recommends what it recommends to everybody. */
const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // As above.
  }
};
const readList = (key: string): readonly unknown[] => {
  try {
    const list: unknown = JSON.parse(read(key) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

/** Tells one browser from another; it says nothing about the person. */
const browserKey = (): string => {
  const known = read(KEYS.browser);
  if (known !== null && BROWSER_KEY.test(known)) return known;
  const made = `mu_${crypto.randomUUID()}`;
  write(KEYS.browser, made);
  return made;
};

interface IViewed {
  readonly id: number;
  /** As it was then; without one only the id is known. */
  readonly card?: IShopProductCardData;
}
const isViewed = (item: unknown): item is IViewed =>
  typeof item === 'object' && item !== null && 'id' in item && Number.isSafeInteger(item.id);
const viewed = (): readonly IViewed[] => readList(KEYS.viewed).filter(isViewed);

/** The cards of what this browser opened, the latest first. */
export const viewedCards = (): readonly IShopProductCardData[] => viewed().flatMap(({ card }) => card ?? []);

const viewedIds = (): readonly number[] => viewed().map(({ id }) => id);
const searches = (): readonly string[] =>
  readList(KEYS.searches).filter((item): item is string => typeof item === 'string' && item.length >= MIN_SEARCH);

/** What this browser did lately, the latest first. */
export const readBehavior = () => ({
  sessionKey: browserKey(),
  recentIds: viewedIds().join(','),
  recentQueries: searches().join('|'),
});

/** Nobody waits for it, and nobody hears when it fails. It goes out also while the page is left. */
export const recordEvent = (event: Omit<RecommendationEvent, 'sessionKey'>): void => {
  visitorApi()
    .POST('/api/v1/recommendations/events', { body: { ...event, sessionKey: browserKey() }, keepalive: true })
    .catch(() => undefined);
};

export const recordView = (productId: number, card: IShopProductCardData): void => {
  const others = viewed().filter(({ id }) => id !== productId);
  write(KEYS.viewed, JSON.stringify([{ id: productId, card }, ...others].slice(0, MAX_VIEWED)));
  recordEvent({ eventType: 'product_view', productId, surface: 'product_detail' });
};

export const recordSearch = (words: string, categorySlug: string | null): void => {
  const search = words.trim().slice(0, MAX_SEARCH);
  if (search.length < MIN_SEARCH) return;
  const others = searches().filter((other) => other.toLowerCase() !== search.toLowerCase());
  write(KEYS.searches, JSON.stringify([search, ...others].slice(0, MAX_SEARCHES)));
  recordEvent({ eventType: 'search', searchQuery: search, categorySlug, surface: 'catalog' });
};

/** The place of the shop that a page counts as. */
export const surfaceOf = (pathname: string): Surface => {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/san-pham/')) return 'product_detail';
  if (pathname === '/cart') return 'cart';
  return pathname === '/wishlist' ? 'wishlist' : 'catalog';
};
