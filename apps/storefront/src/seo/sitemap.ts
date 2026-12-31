import {
  getPublicCategories,
  isIndexableCategory,
  listAllProducts,
  type ProductCardView,
} from '@/features/catalog/utils/data';
import { GUIDES } from '@/features/guides/utils/data';
import { listAllParts } from '@/features/parts/utils/data';
import { partPath, PARTS_PATH } from '@/features/parts/utils/search';
import { LOCALES } from '@/i18n/config';
import { getStorefrontEnv } from '@/lib/shop/env';
import { familyKey, sitemapXmlUrl } from './metadata';

/** One sitemap for each kind of page, so that a search engine shows which kind it does not take up. */
export const SITEMAP_KINDS = ['pages', 'categories', 'products', 'parts', 'guides'] as const;
export type SitemapKind = (typeof SITEMAP_KINDS)[number];

export interface ISitemapPage {
  /** After the language, such as `/cua-hang`. */
  readonly path: string;
  /** When what the page says last changed; without a real date none is given. */
  readonly lastModified?: string | undefined;
  readonly images?: readonly string[] | undefined;
}

const PLAIN_PAGES = [
  '/services',
  '/services/sell',
  '/services/trade',
  '/services/pawn',
  '/services/loyalty',
  '/services/partner',
  '/uu-dai',
  '/contact',
  '/about',
] as const;

const latest = (dates: readonly (string | undefined)[]): string | undefined =>
  dates.filter((date) => date !== undefined).toSorted((one, other) => Date.parse(other) - Date.parse(one))[0];

const latestGuide = latest(GUIDES.map(({ updated }) => updated));

const listPages = async (): Promise<readonly ISitemapPage[]> => {
  const { hasAssistant } = getStorefrontEnv();
  // Without the catalog the pages are still worth listing.
  const catalog = latest((await listAllProducts().catch(() => [])).map(({ updatedAt }) => updatedAt));
  return [
    { path: '', lastModified: catalog },
    { path: '/cua-hang', lastModified: catalog },
    { path: PARTS_PATH },
    { path: '/huong-dan', lastModified: latestGuide },
    ...[...PLAIN_PAGES, ...(hasAssistant ? ['/assistant'] : [])].map((path) => ({ path })),
  ];
};

const listCategories = async (): Promise<readonly ISitemapPage[]> => {
  const [categories, products] = await Promise.all([getPublicCategories(), listAllProducts()]);
  return categories
    .filter((category) => isIndexableCategory(category) && category.slug.trim() !== '')
    .map(({ id, slug }) => ({
      path: `/cua-hang/${slug}`,
      lastModified: latest(products.filter(({ category }) => category?.id === id).map(({ updatedAt }) => updatedAt)),
    }));
};

/** One address for a model of a seller: its page shows every condition, so the newest change of any of them counts. */
const listProductPages = async (): Promise<readonly ISitemapPage[]> => {
  const models = new Map<string, ProductCardView[]>();
  for (const product of (await listAllProducts()).toSorted((one, other) => one.id - other.id)) {
    if (product.slug.trim() === '') continue;
    const units = models.get(familyKey(product));
    if (units) units.push(product);
    else models.set(familyKey(product), [product]);
  }
  return [...models.values()].flatMap((units) =>
    units.slice(0, 1).map(({ slug }) => ({
      path: `/san-pham/${slug}`,
      lastModified: latest(units.map(({ updatedAt }) => updatedAt)),
      images: [...new Set(units.map(({ imageUrl }) => imageUrl.trim()).filter(Boolean))],
    })),
  );
};

const listPartPages = async (): Promise<readonly ISitemapPage[]> =>
  (await listAllParts()).map(({ slug, imageUrl, updatedAt }) => ({
    path: partPath(slug),
    lastModified: updatedAt,
    images: [imageUrl],
  }));

const LISTS: Record<SitemapKind, () => Promise<readonly ISitemapPage[]>> = {
  pages: listPages,
  categories: listCategories,
  products: listProductPages,
  parts: listPartPages,
  guides: () =>
    Promise.resolve(GUIDES.map(({ slug, updated }) => ({ path: `/huong-dan/${slug}`, lastModified: updated }))),
};

export const listSitemap = (kind: SitemapKind): Promise<readonly ISitemapPage[]> => LISTS[kind]();

const HEAD = '<?xml version="1.0" encoding="UTF-8"?>';
const lastmod = (date: string | undefined): string => (date === undefined ? '' : `<lastmod>${date}</lastmod>`);

/** Every page in both languages; each names the other, as its own `<head>` does. */
export const sitemapXml = (base: string, pages: readonly ISitemapPage[]): string => {
  const absolute = (url: string): string =>
    /^https?:\/\//.test(url) ? url : `${base}${url.startsWith('/') ? '' : '/'}${url}`;
  const entries = pages.flatMap(({ path, lastModified, images = [] }) => {
    const alternates = [...LOCALES.map((locale) => [locale, locale] as const), ['x-default', 'vi'] as const]
      .map(([language, locale]) => {
        const href = sitemapXmlUrl(`${base}/${locale}${path}`);
        return `<xhtml:link rel="alternate" hreflang="${language}" href="${href}"/>`;
      })
      .join('');
    const pictures = images
      .map((url) => `<image:image><image:loc>${sitemapXmlUrl(absolute(url))}</image:loc></image:image>`)
      .join('');
    return LOCALES.map(
      (locale) =>
        `<url><loc>${sitemapXmlUrl(`${base}/${locale}${path}`)}</loc>${lastmod(lastModified)}${alternates}${pictures}</url>`,
    );
  });
  return [
    HEAD,
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
};

/** The sitemaps of all kinds, each with its newest change. */
export const sitemapIndexXml = async (base: string): Promise<string> => {
  const kinds = await Promise.all(
    SITEMAP_KINDS.map(async (kind) => {
      const pages = await listSitemap(kind).catch(() => []);
      const newest = latest(pages.map(({ lastModified }) => lastModified));
      return `<sitemap><loc>${base}/sitemaps/${kind}.xml</loc>${lastmod(newest)}</sitemap>`;
    }),
  );
  return [
    HEAD,
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...kinds,
    '</sitemapindex>',
    '',
  ].join('\n');
};
