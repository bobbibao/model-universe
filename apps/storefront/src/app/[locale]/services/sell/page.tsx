import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { faqForService } from '@/features/services/utils/data';
import { BuybackPage } from '@/features/trade-in/pages/buyback-page';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import { breadcrumbSchema, faqSchema, serviceSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { searchKeywords } from '@/seo/keywords';
import { pageMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.sell');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/services/sell',
    title: t('title'),
    description: t('description'),
    keywords: searchKeywords(locale, 'sell'),
  });
}

export default async function Page({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'pages.sell');
  const tCrumb = textsFor(locale, 'crumbs');
  const base = getSiteUrl();
  const questions = faqForService(locale, 'sell');

  return (
    <>
      <JsonLdScript
        data={[
          serviceSchema(base, locale, {
            path: '/services/sell',
            name: t('schemaName'),
            serviceType: 'Model kit buyback',
            description: t('schemaDescription'),
          }),
          breadcrumbSchema(base, locale, [
            [tCrumb('services'), '/services'],
            [t('crumb'), '/services/sell'],
          ]),
          faqSchema(questions),
        ]}
      />
      <BuybackPage locale={locale} service="sell" faqTitle={t('faqTitle')} questions={questions} />
    </>
  );
}
