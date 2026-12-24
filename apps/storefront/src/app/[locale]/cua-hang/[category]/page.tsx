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
import { type PageSearchParams, parseCatalogSearch, toProductListQuery } from '@/features/catalog/search';
import { isEnglish, isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema, organizationId, productItemList } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { categoryKitName, pageMetadata } from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ICategoryPageProps {
  readonly params: Promise<{ readonly locale: string; readonly category: string }>;
}

interface ICategoryProductsPageProps extends ICategoryPageProps {
  readonly searchParams: Promise<PageSearchParams>;
}

const categoryDescription = (kit: string, isEn: boolean): string =>
  isEn
    ? `Shop ${kit} at Model Universe: new and pre-owned model kits with clear condition notes, fair prices and cash on delivery across Vietnam.`
    : `Mua ${kit.replace(/^Mô hình/, 'mô hình')} New & 2hand tại Model Universe: tình trạng ghi rõ từng món, giá minh bạch, ship COD toàn quốc từ Gò Vấp, TP.HCM.`;

export async function generateMetadata({ params }: ICategoryPageProps): Promise<Metadata> {
  const { locale, category } = await params;
  const found = await findPublicCategory(category);
  if (!found) permanentRedirect(`/${locale}/cua-hang`);
  const isEn = isEnglish(locale);
  const kit = categoryKitName(found.name, locale);

  return pageMetadata(getSiteUrl(), {
    locale,
    path: `/cua-hang/${found.slug}`,
    title: isEn ? `${kit} – New and Pre-owned Model Kits` : `${kit} New & 2hand`,
    description: categoryDescription(kit, isEn),
    keywords: isEn
      ? undefined
      : [
          found.name,
          kit.toLowerCase(),
          `${categoryKitName(found.name, 'en')} 2hand`,
          `${categoryKitName(found.name, 'en')} new`,
          'mô hình lắp ráp',
        ],
    isNoIndex: !isIndexableCategory(found),
  });
}

export default async function CategoryPage({ params, searchParams }: ICategoryProductsPageProps) {
  const { locale, category } = await params;
  if (!isLocale(locale)) notFound();
  const found = await findPublicCategory(category);
  if (!found) permanentRedirect(`/${locale}/cua-hang`);
  const isEn = isEnglish(locale);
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
            name: isEn ? `${categoryKitName(found.name, locale)} model kits` : categoryKitName(found.name, locale),
            url: `${base}/${locale}/cua-hang/${found.slug}`,
            provider: { '@id': organizationId(base) },
            ...(products.items.length > 0 ? { mainEntity: productItemList(base, locale, products.items) } : {}),
          },
          breadcrumbSchema(base, locale, [
            [isEn ? 'Store' : 'Cửa hàng', '/cua-hang'],
            [found.name, `/cua-hang/${found.slug}`],
          ]),
        ]}
      />
      <CatalogView
        locale={locale}
        title={found.name}
        description={categoryDescription(categoryKitName(found.name, locale), isEn)}
        activeCategorySlug={found.slug}
        categories={categories.filter(isIndexableCategory)}
        choices={choices}
        search={search}
        products={products}
      />
    </>
  );
}
