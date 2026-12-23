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
    path: '/services/loyalty',
    title: isEn
      ? 'Collector Club Membership – Points and Perks'
      : 'Hội Viên Collector Club – Tích Điểm & Ưu Đãi Mô Hình',
    description: isEn
      ? 'Join the Model Universe Collector Club: earn points on every order, tier discounts and early access to rare, limited model kits.'
      : 'Gia nhập Collector Club của Model Universe: tích điểm mỗi đơn mô hình, chiết khấu theo hạng thành viên và ưu tiên sở hữu mô hình hiếm, số lượng giới hạn.',
    keywords: isEn ? undefined : ['hội viên mô hình', 'tích điểm mô hình', 'ưu đãi gunpla', 'collector club'],
  });
}

export default async function MembershipPage({ params }: ILocalePageProps) {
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
            [isEn ? 'Membership' : 'Hội viên', '/services/loyalty'],
          ]),
        ]}
      />
      <ServiceDetailView locale={locale} serviceKey="loyalty" />
    </>
  );
}
