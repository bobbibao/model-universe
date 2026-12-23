import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServicesOverviewView } from '@/features/services/components/services-overview-view';
import { FAQ_LIST, localizeFaq } from '@/features/services/data';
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
    path: '/services',
    title: isEn
      ? 'Model Kit Services: Buyback, Trade, Pawn and Assembly'
      : 'Dịch Vụ Mô Hình: Thu Mua, Trade, Cầm Cố, Lắp Ráp',
    description: isEn
      ? 'Model kit services at Model Universe, Ho Chi Minh City: buyback of Gunpla, mecha and Chinese kits, trades, pawn loans, holds and assembly help. Quick quotes on Zalo.'
      : 'Dịch vụ mô hình tại Model Universe (Gò Vấp, TP.HCM): thu mua mô hình Gunpla, Mecha, kit Trung Quốc, trade đổi mô hình, cầm cố theo thỏa thuận, giữ hàng và hỗ trợ lắp ráp. Báo giá nhanh qua Zalo.',
    keywords: isEn
      ? undefined
      : [
          'dịch vụ mô hình',
          'thu mua mô hình',
          'trade mô hình',
          'cầm mô hình',
          'lắp ráp mô hình thuê',
          'giữ hàng mô hình',
        ],
  });
}

export default async function ServicesPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isEn = isEnglish(locale);
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript
        data={[
          serviceSchema(base, locale, {
            path: '/services',
            name: isEn
              ? 'Model kit services: buyback, trade, pawn and assembly'
              : 'Dịch vụ mô hình: thu mua, trade, cầm cố, lắp ráp',
            serviceType: 'Model kit services',
            description: isEn
              ? 'Buyback, trades, pawn loans, holds and assembly help for Gunpla, mecha and Chinese model kits in Ho Chi Minh City and across Vietnam.'
              : 'Thu mua, trade, cầm cố, giữ hàng và hỗ trợ lắp ráp mô hình Gunpla, Mecha, kit Trung Quốc tại Gò Vấp, TP.HCM và toàn quốc.',
          }),
          faqSchema(localizeFaq(FAQ_LIST, isEn)),
          breadcrumbSchema(base, locale, [[isEn ? 'Services' : 'Dịch vụ', '/services']]),
        ]}
      />
      <ServicesOverviewView locale={locale} />
    </>
  );
}
