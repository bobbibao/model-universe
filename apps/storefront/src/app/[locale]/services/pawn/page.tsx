import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServiceDetailView } from '@/features/services/components/service-detail-view';
import { faqForService } from '@/features/services/data';
import { isEnglish, isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema, faqSchema, serviceSchema } from '@/seo/json-ld';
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
    path: '/services/pawn',
    title: isEn
      ? 'Pawn Loans on Model Kits – Gunpla and Mecha'
      : 'Cầm Mô Hình Gundam, Gunpla, Mecha – Cầm Cố Uy Tín Gò Vấp',
    description: isEn
      ? 'Pawn loans on Gundam, Gunpla, mecha and Chinese model kits at Model Universe, Go Vap, Ho Chi Minh City: quick valuation, a clear written contract, dry-cabinet storage, redeem within the term.'
      : 'Cầm cố mô hình Gundam, Gunpla, Mecha, kit Trung Quốc theo thỏa thuận tại Model Universe, Gò Vấp, TP.HCM: định giá nhanh, hợp đồng rõ ràng, bảo quản tủ chống ẩm, chuộc lại trong thời hạn hợp đồng.',
    keywords: isEn
      ? undefined
      : ['cầm mô hình', 'cầm đồ mô hình', 'cầm gundam', 'cầm cố mô hình', 'cầm figure', 'cầm mô hình gò vấp'],
  });
}

export default async function PawnModelsPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isEn = isEnglish(locale);
  const base = getSiteUrl();
  const questions = faqForService('pawn', isEn);

  return (
    <>
      <JsonLdScript
        data={[
          serviceSchema(base, locale, {
            path: '/services/pawn',
            name: isEn ? 'Pawn loans on model kits' : 'Cầm cố mô hình',
            serviceType: 'Pawn loan on collectibles',
            description: isEn
              ? 'Pawn loans on Gundam, Gunpla, mecha and Chinese kits by agreement: valuation, a written contract, dry-cabinet storage and redemption within the term.'
              : 'Cầm cố mô hình Gundam, Gunpla, Mecha, kit Trung Quốc theo thỏa thuận: định giá, hợp đồng rõ ràng, bảo quản tủ chống ẩm và chuộc lại trong thời hạn.',
          }),
          breadcrumbSchema(base, locale, [
            [isEn ? 'Services' : 'Dịch vụ', '/services'],
            [isEn ? 'Pawn loans' : 'Cầm cố mô hình', '/services/pawn'],
          ]),
          faqSchema(questions),
        ]}
      />
      <ServiceDetailView
        locale={locale}
        serviceKey="pawn"
        faqTitle={isEn ? 'Questions about pawn loans' : 'Câu hỏi thường gặp về cầm cố mô hình'}
        faqItems={questions}
      />
    </>
  );
}
