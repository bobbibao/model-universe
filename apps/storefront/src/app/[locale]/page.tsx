import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HomeView } from '@/features/home/components/home-view';
import { isEnglish, isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { organizationSchema, websiteSchema } from '@/seo/json-ld';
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
    path: '',
    isAbsoluteTitle: true,
    title: isEn
      ? 'Model Universe – Model Kits, Gunpla & Mecha, New and Pre-owned'
      : 'Vũ Trụ Mô Hình (Model Universe) – Mô Hình Lắp Ráp New & 2hand',
    description: isEn
      ? 'Model Universe (Vũ Trụ Mô Hình): new and pre-owned model kits – Gunpla, mecha, robot and Chinese kits. Buyback, trade, pawn loans and assembly help. Ho Chi Minh City, COD across Vietnam.'
      : 'Vũ Trụ Mô Hình – Model Universe: mua bán mô hình Gundam (Gunpla), Mecha, Robot, kit Trung Quốc New & 2hand. Thu mua, trade, cầm cố, hỗ trợ lắp ráp. Gò Vấp, TP.HCM, COD toàn quốc.',
    keywords: isEn
      ? [
          'model universe',
          'model kits vietnam',
          'gunpla vietnam',
          'mecha model kits',
          'chinese model kits',
          'pre-owned gunpla',
        ]
      : [
          'model universe',
          'vũ trụ mô hình',
          'mô hình lắp ráp',
          'shop mô hình gò vấp',
          'mô hình mecha',
          'mô hình lắp ráp trung quốc',
          'gundam 2hand',
          'thu mua mô hình',
          'cầm mô hình',
        ],
  });
}

export default async function HomePage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript data={[websiteSchema(base, locale), organizationSchema(base, locale)]} />
      <HomeView locale={locale} />
    </>
  );
}
