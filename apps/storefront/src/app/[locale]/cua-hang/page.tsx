import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CatalogView } from '@/features/catalog/components/catalog-view';
import { getFilterChoices, getPublicCategories, isIndexableCategory, listProducts } from '@/features/catalog/data';
import { type PageSearchParams, parseCatalogSearch, toProductListQuery } from '@/features/catalog/search';
import { isEnglish, isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema, organizationId, productItemList, websiteId } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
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
  const isEn = isEnglish(locale);
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/cua-hang',
    title: isEn
      ? 'Shop Model Kits: Gunpla, Mecha and Chinese Kits'
      : 'Cửa Hàng Mô Hình Lắp Ráp: Gunpla, Mecha, Kit Trung Quốc',
    description: isEn
      ? 'Shop new and pre-owned model kits: Gunpla, Gundam, mecha, robot and Chinese kits such as Motor Nuclear and CangDao. Clear condition notes, fair prices, cash on delivery across Vietnam.'
      : 'Mua mô hình lắp ráp Gunpla, Gundam, Mecha, Robot và kit Trung Quốc (Motor Nuclear, CangDao…) New & 2hand. Tình trạng ghi rõ từng món, giá minh bạch, ship COD toàn quốc từ Gò Vấp, TP.HCM.',
    keywords: isEn
      ? undefined
      : [
          'mô hình lắp ráp',
          'cửa hàng mô hình',
          'shop gundam',
          'gunpla 2hand',
          'mô hình mecha',
          'mô hình robot',
          'mô hình lắp ráp trung quốc',
          'motor nuclear',
          'cangdao',
        ],
  });
}

export default async function ShopPage({ params, searchParams }: IShopPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isEn = isEnglish(locale);
  const base = getSiteUrl();
  const search = parseCatalogSearch(await searchParams);
  const [categories, choices, products] = await Promise.all([
    getPublicCategories(),
    getFilterChoices(),
    listProducts(toProductListQuery(search)),
  ]);

  return (
    <>
      <JsonLdScript
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: isEn ? 'Model kits at Model Universe' : 'Mô hình lắp ráp tại Model Universe',
            url: `${base}/${locale}/cua-hang`,
            isPartOf: { '@id': websiteId(base) },
            provider: { '@id': organizationId(base) },
            ...(products.items.length > 0 ? { mainEntity: productItemList(base, locale, products.items) } : {}),
          },
          breadcrumbSchema(base, locale, [[isEn ? 'Store' : 'Cửa hàng', '/cua-hang']]),
        ]}
      />
      <CatalogView
        locale={locale}
        title={isEn ? 'Model kit store' : 'Cửa hàng mô hình lắp ráp'}
        description={
          isEn
            ? 'New and pre-owned Gunpla, mecha, and Chinese model kits with transparent condition notes and nationwide COD shipping.'
            : 'Mô hình Gunpla, Mecha và kit Trung Quốc New & 2hand với tình trạng ghi rõ từng món và giao hàng COD toàn quốc.'
        }
        categories={categories.filter(isIndexableCategory)}
        choices={choices}
        search={search}
        products={products}
      />
    </>
  );
}
