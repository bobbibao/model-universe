import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContactView } from '@/features/contact/components/contact-view';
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
    path: '/contact',
    title: isEn
      ? 'Contact and Directions – Model Universe, Ho Chi Minh City'
      : 'Liên Hệ & Địa Chỉ Shop Mô Hình Gò Vấp, TP.HCM',
    description: isEn
      ? 'Contact Model Universe: hotline/Zalo 0373 725 104, 730/126 Le Duc Tho, An Hoi Dong (Go Vap), Ho Chi Minh City. Kit advice and quotes for buyback, trades, pawn loans and assembly.'
      : 'Liên hệ Model Universe: hotline/Zalo 0373 725 104, 730/126 Lê Đức Thọ, An Hội Đông (Gò Vấp), TP.HCM. Tư vấn chọn mô hình, báo giá thu mua, trade, cầm cố và lắp ráp.',
    keywords: isEn
      ? undefined
      : [
          'liên hệ model universe',
          'địa chỉ shop mô hình',
          'shop mô hình gò vấp',
          'shop gundam tphcm',
          'shop mô hình lê đức thọ',
        ],
  });
}

export default async function ContactPage({ params }: ILocalePageProps) {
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
            '@type': 'ContactPage',
            name: isEn ? 'Contact Model Universe' : 'Liên hệ Model Universe',
            url: `${base}/${locale}/contact`,
            about: { '@id': organizationId(base) },
          },
          organizationSchema(base, locale),
          breadcrumbSchema(base, locale, [[isEn ? 'Contact' : 'Liên hệ', '/contact']]),
        ]}
      />
      <ContactView locale={locale} />
    </>
  );
}
