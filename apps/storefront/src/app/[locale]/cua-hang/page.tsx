import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  EMPTY_FILTER_CHOICES,
  getFilterChoices,
  getPublicCategories,
  listProducts,
} from '@/features/catalog/utils/data';
import { CatalogPage } from '@/features/catalog/pages/catalog-page';
import { parseCatalogSearch, toProductListQuery } from '@/features/catalog/utils/search';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import type { PageSearchParams } from '@/lib/utils/search-params';
import { breadcrumbSchema, organizationId, productItemList, websiteId } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { searchKeywords } from '@/seo/keywords';
import { pageMetadata } from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

interface IShopPageProps extends ILocalePageProps {
  readonly searchParams: Promise<PageSearchParams>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.store');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/cua-hang',
    title: t('title'),
    description: t('description'),
    keywords: searchKeywords(locale, 'store'),
  });
}

export default async function Page({ params, searchParams }: IShopPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'pages.store');
  const tCrumb = textsFor(locale, 'crumbs');
  const base = getSiteUrl();
  const search = parseCatalogSearch(await searchParams);
  const [categories, choices, products] = await Promise.all([
    getPublicCategories().catch(() => []),
    getFilterChoices().catch(() => EMPTY_FILTER_CHOICES),
    // The page says that it has no answer and tries again.
    listProducts(toProductListQuery(search)).catch(() => null),
  ]);

  return (
    <>
      <JsonLdScript
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: t('schemaName'),
            url: `${base}/${locale}/cua-hang`,
            isPartOf: { '@id': websiteId(base) },
            provider: { '@id': organizationId(base) },
            ...(products && products.items.length > 0
              ? { mainEntity: productItemList(base, locale, products.items) }
              : {}),
          },
          breadcrumbSchema(base, locale, [[tCrumb('store'), '/cua-hang']]),
        ]}
      />
      <CatalogPage
        title={categories.find(({ slug }) => slug === search.category)?.name ?? t('heading')}
        categories={categories}
        choices={choices}
        search={search}
        products={products}
      />
    </>
  );
}
