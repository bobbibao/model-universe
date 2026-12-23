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
    path: '/services/trade',
    title: isEn
      ? 'Trade Model Kits – Swap and Trade-in Gunpla and Mecha'
      : 'Trade Mô Hình – Trao Đổi, Thu Cũ Đổi Mới Gunpla & Mecha',
    description: isEn
      ? 'Trade your model kits at Model Universe: we value your Gunpla, mecha or Chinese kit and you top up the difference for the kit you want. Ho Chi Minh City and nationwide.'
      : 'Trade (trao đổi) mô hình lắp ráp Gunpla, Mecha, kit Trung Quốc tại Model Universe: định giá mô hình cũ của bạn, bù chênh lệch linh hoạt để lên đời bộ sưu tập. Gò Vấp, TP.HCM và toàn quốc.',
    keywords: isEn
      ? undefined
      : [
          'trade mô hình',
          'trao đổi mô hình',
          'đổi gundam',
          'thu cũ đổi mới mô hình',
          'trade gunpla',
          'đổi mô hình cũ lấy mới',
        ],
  });
}

export default async function TradeModelsPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isEn = isEnglish(locale);
  const base = getSiteUrl();
  const questions = faqForService('trade', isEn);

  return (
    <>
      <JsonLdScript
        data={[
          serviceSchema(base, locale, {
            path: '/services/trade',
            name: isEn ? 'Model kit trade and trade-in' : 'Trade, trao đổi mô hình lắp ráp',
            serviceType: 'Model kit trade-in',
            description: isEn
              ? 'We value your kit and you top up the difference for another Gunpla, mecha or Chinese kit at Model Universe.'
              : 'Định giá mô hình cũ và bù chênh lệch để đổi lấy mô hình Gunpla, Mecha, kit Trung Quốc khác tại Model Universe.',
          }),
          breadcrumbSchema(base, locale, [
            [isEn ? 'Services' : 'Dịch vụ', '/services'],
            [isEn ? 'Trade' : 'Trade mô hình', '/services/trade'],
          ]),
          faqSchema(questions),
        ]}
      />
      <ServiceDetailView
        locale={locale}
        serviceKey="trade"
        faqTitle={isEn ? 'Questions about trading kits' : 'Câu hỏi thường gặp về trade mô hình'}
        faqItems={questions}
      />
    </>
  );
}
