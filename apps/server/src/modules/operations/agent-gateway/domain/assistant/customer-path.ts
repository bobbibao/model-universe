const PAGES = new Set([
  '/',
  '/shop',
  '/search',
  '/cua-hang',
  '/cart',
  '/wishlist',
  '/order-history',
  '/user-profile',
  '/contact',
  '/about',
  '/assistant',
  '/auth/signin',
  '/auth/signup',
  '/reservations',
  '/uu-dai',
  '/huong-dan',
  '/services',
  '/services/reserve',
  '/services/loyalty',
  '/services/sell',
  '/services/trade',
  '/services/pawn',
  '/services/partner',
]);
const SEARCH_PAGES = new Set(['/shop', '/search', '/cua-hang']);
const SEARCH_FILTERS = new Set([
  'q',
  'category',
  'scale',
  'condition',
  'brand',
  'minPrice',
  'maxPrice',
  'sort',
  'inStock',
  'channel',
  'page',
]);
const PRODUCT_PAGE = /^\/(?:shop\/product\/([1-9]\d{0,8})|san-pham\/([a-z0-9]+(?:-[a-z0-9]+)*))$/;
const MAX_LENGTH = 600;
const SHOP = 'https://shop.invalid';

/** A page of the shop without its language, or `null`: the assistant sends nobody to another site or an unknown page. */
export const customerPath = (path: string): string | null => {
  if (path.length > MAX_LENGTH || !path.startsWith('/') || /^\/\/|[\\\s]/.test(path)) return null;
  const { origin, pathname, search, searchParams, hash } = new URL(path, SHOP);
  if (origin !== SHOP || !(PAGES.has(pathname) || PRODUCT_PAGE.test(pathname))) return null;
  const isKnownSearch = [...searchParams.keys()].every(
    (name) => SEARCH_PAGES.has(pathname) && SEARCH_FILTERS.has(name),
  );
  if (!isKnownSearch || (hash && !(pathname === '/cart' && hash === '#checkout'))) return null;
  return `${pathname}${search}${hash}`;
};

/** The product a page shows, by id or slug. */
export const productKeyOf = (path: string): number | string | null => {
  const [, id, slug] = PRODUCT_PAGE.exec(path) ?? [];
  return id === undefined ? (slug ?? null) : Number(id);
};

/** The address of a product as the agent knows it. */
export const productPath = (id: number): string => `/shop/product/${String(id)}`;
