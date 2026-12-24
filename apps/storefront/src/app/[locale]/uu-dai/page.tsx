import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DealsView } from '@/features/catalog/components/deals-view';
import { listDiscountedProducts } from '@/features/catalog/data';
import { isEnglish, isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { pageMetadata } from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const isEn = isEnglish(locale);
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/uu-dai',
    title: isEn
      ? 'Model Kit Deals: Vouchers, Shipping Offers and Flash Sales'
      : 'Ưu Đãi Mô Hình Lắp Ráp: Voucher, Freeship, Flash Sale',
    description: isEn
      ? 'Vouchers, shipping offers, flash sales and daily check-in rewards on new and pre-owned Gunpla, mecha and Chinese model kits at Model Universe.'
      : 'Tổng hợp voucher, mã freeship, flash sale và quà điểm danh khi mua mô hình Gunpla, Mecha, kit Trung Quốc New & 2hand tại Model Universe.',
    keywords: isEn
      ? undefined
      : ['ưu đãi mô hình', 'voucher mô hình', 'sale gundam', 'flash sale mô hình', 'mô hình giá rẻ'],
  });
}

export default async function PromotionsPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isEn = isEnglish(locale);
  const base = getSiteUrl();
  // The vouchers of the page do not need the catalog.
  const discountedProducts = await listDiscountedProducts().catch(() => []);

  return (
    <>
      <JsonLdScript data={[breadcrumbSchema(base, locale, [[isEn ? 'Deals' : 'Ưu đãi', '/uu-dai']])]} />
      <DealsView locale={locale} products={discountedProducts} />
    </>
  );
}
