import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AboutView } from '@/features/about/components/about-view';
import { isEnglish, isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema, organizationId, organizationSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { pageMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const isEn = isEnglish(locale);
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/about',
    title: isEn
      ? 'About Model Universe (Vũ Trụ Mô Hình) – Model Kit Shop'
      : 'Giới Thiệu Vũ Trụ Mô Hình – Shop Mô Hình Gò Vấp',
    description: isEn
      ? 'Model Universe (Vũ Trụ Mô Hình) is a model kit shop in Ho Chi Minh City: new and pre-owned Gunpla, mecha and Chinese kits, buyback, trades, pawn loans and assembly help.'
      : 'Vũ Trụ Mô Hình (Model Universe) – shop mô hình lắp ráp tại Gò Vấp, TP.HCM: mua bán Gunpla, Mecha, kit Trung Quốc New & 2hand, thu mua, trade, cầm cố và hỗ trợ lắp ráp. Kết nối đam mê – Mở rộng bộ sưu tập.',
    keywords: isEn
      ? undefined
      : [
          'vũ trụ mô hình',
          'model universe là gì',
          'giới thiệu model universe',
          'shop mô hình uy tín',
          'shop mô hình gò vấp',
        ],
  });
}

export default async function AboutPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isEn = isEnglish(locale);
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'AboutPage',
            name: isEn ? 'About Model Universe' : 'Giới thiệu Vũ Trụ Mô Hình – Model Universe',
            url: `${base}/${locale}/about`,
            about: { '@id': organizationId(base) },
          },
          organizationSchema(base, locale),
          breadcrumbSchema(base, locale, [[isEn ? 'About' : 'Giới thiệu', '/about']]),
        ]}
      />
      <AboutView locale={locale} />
    </>
  );
}
