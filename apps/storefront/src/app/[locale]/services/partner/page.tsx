import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServiceDetailView } from '@/features/services/components/service-detail-view';
import { isEnglish, isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema } from '@/seo/json-ld';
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
    path: '/services/partner',
    title: isEn ? 'Partner Program for Model Kit Sellers' : 'Hợp Tác Đối Tác & Ký Gửi Mô Hình',
    description: isEn
      ? 'Partner program for shops, distributors and collectors who want to list or consign model kits on Model Universe.'
      : 'Chương trình hợp tác cho cửa hàng, nhà phân phối và collector muốn ký gửi, mở rộng kênh bán mô hình lắp ráp trên Model Universe.',
    keywords: isEn ? undefined : ['ký gửi mô hình', 'hợp tác bán mô hình', 'đối tác mô hình'],
  });
}

export default async function PartnerPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isEn = isEnglish(locale);
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript
        data={[
          breadcrumbSchema(base, locale, [
            [isEn ? 'Services' : 'Dịch vụ', '/services'],
            [isEn ? 'Partners' : 'Đối tác', '/services/partner'],
          ]),
        ]}
      />
      <ServiceDetailView locale={locale} serviceKey="partner" />
    </>
  );
}
