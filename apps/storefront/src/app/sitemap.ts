import type { MetadataRoute } from 'next';
import { getPublicCategories, isIndexableCategory, listAllProducts } from '@/features/catalog/data';
import { GUIDES } from '@/features/guides/data';
import { getStorefrontEnv } from '@/lib/env';
import { familyCanonicals, sitemapXmlUrl } from '@/seo/metadata';

export const dynamic = 'force-dynamic';

// /sitemap.xml: complete index of indexable public storefront pages in both vi and en, matching web-ecommerce output.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { siteUrl: base, hasAssistant } = getStorefrontEnv();
  const toAbsolute = (url: string): string =>
    /^https?:\/\//.test(url) ? url : `${base}${url.startsWith('/') ? '' : '/'}${url}`;

  const entry = (
    path: string,
    priority: number,
    changeFrequency: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never',
    extra: { readonly lastModified?: string | undefined; readonly images?: readonly string[] | undefined } = {},
  ): MetadataRoute.Sitemap[number] => ({
    url: `${base}/vi${path}`,
    ...(extra.lastModified ? { lastModified: new Date(extra.lastModified) } : {}),
    changeFrequency,
    priority,
    alternates: {
      languages: {
        vi: `${base}/vi${path}`,
        en: `${base}/en${path}`,
      },
    },
    ...(extra.images?.length ? { images: [...extra.images] } : {}),
  });

  // Without the catalog the rest of the site is still worth listing.
  const [categories, products] = await Promise.all([
    getPublicCategories().catch(() => []),
    listAllProducts().catch(() => []),
  ]);

  return [
    entry('', 1.0, 'daily'),
    entry('/cua-hang', 0.95, 'daily'),
    entry('/services', 0.85, 'weekly'),
    entry('/services/sell', 0.85, 'weekly'),
    entry('/services/trade', 0.8, 'weekly'),
    entry('/services/pawn', 0.8, 'weekly'),
    entry('/uu-dai', 0.7, 'daily'),
    entry('/contact', 0.7, 'monthly'),
    entry('/about', 0.6, 'monthly'),
    ...(hasAssistant ? [entry('/assistant', 0.6, 'monthly')] : []),
    entry('/huong-dan', 0.7, 'weekly'),
    ...GUIDES.map((guide) => entry(`/huong-dan/${guide.slug}`, 0.7, 'monthly', { lastModified: guide.updated })),
    entry('/services/loyalty', 0.5, 'monthly'),
    entry('/services/partner', 0.5, 'monthly'),
    ...categories.filter(isIndexableCategory).map((category) => entry(`/cua-hang/${category.slug}`, 0.85, 'daily')),
    ...familyCanonicals(products).map((product) =>
      entry(`/san-pham/${product.slug}`, 0.8, 'daily', {
        images: product.imageUrl ? [sitemapXmlUrl(toAbsolute(product.imageUrl))] : [],
      }),
    ),
  ];
}
