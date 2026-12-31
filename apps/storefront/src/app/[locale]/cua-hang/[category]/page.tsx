import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  EMPTY_FILTER_CHOICES,
  findPublicCategory,
  getFilterChoices,
  getPublicCategories,
  isIndexableCategory,
  listProducts,
} from '@/features/catalog/utils/data';
import { CatalogPage } from '@/features/catalog/pages/catalog-page';
import { parseCatalogSearch, toProductListQuery } from '@/features/catalog/utils/search';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import type { PageSearchParams } from '@/lib/utils/search-params';
import { breadcrumbSchema, organizationId, productItemList } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { bareCategoryName, categoryKitName, pageMetadata } from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ICategoryPageProps {
  readonly params: Promise<{ readonly locale: string; readonly category: string }>;
}

interface ICategoryProductsPageProps extends ICategoryPageProps {
  readonly searchParams: Promise<PageSearchParams>;
}

const categoryDescription = (name: string, locale: string): string =>
  textsFor(locale, 'pages.category')('description', { kit: bareCategoryName(name) });

export async function generateMetadata({ params }: ICategoryPageProps): Promise<Metadata> {
  const { locale, category } = await params;
  const found = await findPublicCategory(category);
  if (!found) permanentRedirect(`/${locale}/cua-hang`);
  const t = textsFor(locale, 'pages.category');
  const kit = categoryKitName(found.name, locale);

  return pageMetadata(getSiteUrl(), {
    locale,
    path: `/cua-hang/${found.slug}`,
    title: t('title', { kit }),
    description: categoryDescription(found.name, locale),
    // Only the Vietnamese page is found by such words.
    keywords:
      locale === 'vi'
        ? [
            found.name,
            kit.toLowerCase(),
            `${bareCategoryName(found.name)} 2hand`,
            `${bareCategoryName(found.name)} new`,
            'mô hình lắp ráp',
          ]
        : undefined,
    isNoIndex: !isIndexableCategory(found),
  });
}

export default async function Page({ params, searchParams }: ICategoryProductsPageProps) {
  const { locale, category } = await params;
  if (!isLocale(locale)) notFound();
  const found = await findPublicCategory(category);
  if (!found) permanentRedirect(`/${locale}/cua-hang`);
  const base = getSiteUrl();
  const search = parseCatalogSearch(await searchParams, found.slug);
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
            name: textsFor(locale, 'pages.category')('schemaName', { kit: bareCategoryName(found.name) }),
            url: `${base}/${locale}/cua-hang/${found.slug}`,
            provider: { '@id': organizationId(base) },
            ...(products && products.items.length > 0
              ? { mainEntity: productItemList(base, locale, products.items) }
              : {}),
          },
          breadcrumbSchema(base, locale, [
            [textsFor(locale, 'crumbs')('store'), '/cua-hang'],
            [found.name, `/cua-hang/${found.slug}`],
          ]),
        ]}
      />
      <CatalogPage title={found.name} categories={categories} choices={choices} search={search} products={products} />
    </>
  );
}
