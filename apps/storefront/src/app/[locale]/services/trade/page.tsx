import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServiceDetailView } from '@/features/services/components/service-detail-view';
import { faqForService } from '@/features/services/data';
import { TradeInSection } from '@/features/trade-in/components/trade-in-section';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema, faqSchema, serviceSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { searchKeywords } from '@/seo/keywords';
import { pageMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.trade');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/services/trade',
    title: t('title'),
    description: t('description'),
    keywords: searchKeywords(locale, 'trade'),
  });
}

export default async function TradeModelsPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'pages.trade');
  const tCrumb = textsFor(locale, 'crumbs');
  const base = getSiteUrl();
  const questions = faqForService(locale, 'trade');

  return (
    <>
      <JsonLdScript
        data={[
          serviceSchema(base, locale, {
            path: '/services/trade',
            name: t('schemaName'),
            serviceType: 'Model kit trade-in',
            description: t('schemaDescription'),
          }),
          breadcrumbSchema(base, locale, [
            [tCrumb('services'), '/services'],
            [t('crumb'), '/services/trade'],
          ]),
          faqSchema(questions),
        ]}
      />
      <ServiceDetailView locale={locale} serviceKey="trade" faqTitle={t('faqTitle')} faqItems={questions}>
        <TradeInSection locale={locale} service="trade" />
      </ServiceDetailView>
    </>
  );
}
