import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MembershipIsland } from '@/features/loyalty/islands/membership.island';
import { ServiceDetailView } from '@/features/services/components/service-detail-view';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { searchKeywords } from '@/seo/keywords';
import { pageMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.loyalty');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/services/loyalty',
    title: t('title'),
    description: t('description'),
    keywords: searchKeywords(locale, 'loyalty'),
  });
}

export default async function MembershipPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'pages.loyalty');
  const tCrumb = textsFor(locale, 'crumbs');
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript
        data={[
          breadcrumbSchema(base, locale, [
            [tCrumb('services'), '/services'],
            [t('crumb'), '/services/loyalty'],
          ]),
        ]}
      />
      <ServiceDetailView locale={locale} serviceKey="loyalty">
        <PageTexts
          locale={locale}
          namespaces={[
            'account',
            'addressPicker',
            'addresses',
            'calendar',
            'checkout',
            'common',
            'loyalty',
            'member',
            'membership',
            'refusals',
            'requests',
            'tiers',
          ]}
        >
          <MembershipIsland />
        </PageTexts>
      </ServiceDetailView>
    </>
  );
}
