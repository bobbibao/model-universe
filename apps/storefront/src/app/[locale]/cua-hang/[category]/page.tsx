import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { CatalogView } from '@/features/catalog/components/catalog-view';
import {
  findPublicCategory,
  getFilterChoices,
  getPublicCategories,
  isIndexableCategory,
  listProducts,
} from '@/features/catalog/data';
import { parseCatalogSearch, toProductListQuery } from '@/features/catalog/search';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/env';
import type { PageSearchParams } from '@/lib/search-params';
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

export default async function CategoryPage({ params, searchParams }: ICategoryProductsPageProps) {
  const { locale, category } = await params;
  if (!isLocale(locale)) notFound();
  const found = await findPublicCategory(category);
  if (!found) permanentRedirect(`/${locale}/cua-hang`);
  const base = getSiteUrl();
  const search = parseCatalogSearch(await searchParams);
  const [categories, choices, products] = await Promise.all([
    getPublicCategories(),
    getFilterChoices(),
    listProducts(toProductListQuery(search, found.slug)),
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
            ...(products.items.length > 0 ? { mainEntity: productItemList(base, locale, products.items) } : {}),
          },
          breadcrumbSchema(base, locale, [
            [textsFor(locale, 'crumbs')('store'), '/cua-hang'],
            [found.name, `/cua-hang/${found.slug}`],
          ]),
        ]}
      />
      <CatalogView
        locale={locale}
        title={found.name}
        description={categoryDescription(found.name, locale)}
        activeCategorySlug={found.slug}
        categories={categories.filter(isIndexableCategory)}
        choices={choices}
        search={search}
        products={products}
      />
    </>
  );
}
