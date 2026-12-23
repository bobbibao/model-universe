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
    path: '/services/sell',
    title: isEn
      ? 'Sell Your Model Kits – Gunpla and Mecha Buyback'
      : 'Thu Mua Mô Hình Gundam, Gunpla, Mecha Giá Tốt – TP.HCM',
    description: isEn
      ? 'We buy model kits: Gundam, Gunpla, mecha and Chinese kits, new or pre-owned, built or without the box. Quote from photos, fast payment. Ho Chi Minh City, kits accepted from all of Vietnam.'
      : 'Thu mua mô hình lắp ráp Gundam, Gunpla, Mecha, kit Trung Quốc (Motor Nuclear, CangDao…) New & 2hand, kể cả đã ráp, thiếu hộp. Báo giá nhanh qua ảnh, thanh toán ngay. Gò Vấp, TP.HCM, nhận hàng toàn quốc.',
    keywords: isEn
      ? undefined
      : [
          'thu mua mô hình',
          'thu mua gundam',
          'thu mua gunpla cũ',
          'thu mua mô hình cũ',
          'thu mua mô hình lắp ráp',
          'thanh lý mô hình',
          'thu mua motor nuclear',
        ],
  });
}

export default async function SellModelsPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isEn = isEnglish(locale);
  const base = getSiteUrl();
  const questions = faqForService('sell', isEn);

  return (
    <>
      <JsonLdScript
        data={[
          serviceSchema(base, locale, {
            path: '/services/sell',
            name: isEn
              ? 'Model kit buyback: Gundam, Gunpla, mecha and Chinese kits'
              : 'Thu mua mô hình Gundam, Gunpla, Mecha, kit Trung Quốc',
            serviceType: 'Model kit buyback',
            description: isEn
              ? 'Buyback of new and pre-owned model kits, including built, part-built, boxless or incomplete kits. Quotes from photos, paid by bank transfer or cash.'
              : 'Thu mua mô hình lắp ráp New và 2hand, kể cả đã ráp, ráp dở, thiếu hộp hoặc thiếu phụ kiện. Báo giá qua ảnh, thanh toán chuyển khoản hoặc tiền mặt.',
          }),
          breadcrumbSchema(base, locale, [
            [isEn ? 'Services' : 'Dịch vụ', '/services'],
            [isEn ? 'Sell your kits' : 'Thu mua mô hình', '/services/sell'],
          ]),
          faqSchema(questions),
        ]}
      />
      <ServiceDetailView
        locale={locale}
        serviceKey="sell"
        faqTitle={isEn ? 'Questions about selling your kits' : 'Câu hỏi thường gặp về thu mua mô hình'}
        faqItems={questions}
      />
    </>
  );
}
