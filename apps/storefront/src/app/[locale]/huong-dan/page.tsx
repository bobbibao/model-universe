import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuideListPage } from '@/features/guides/pages/guide-list-page';
import { guidesFor } from '@/features/guides/utils/data';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import { breadcrumbSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { pageMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.guides');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/huong-dan',
    title: t('title'),
    description: t('description'),
  });
}

export default async function Page({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'pages.guides');
  const tCrumbs = textsFor(locale, 'crumbs');
  const guides = guidesFor(locale);
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: t('title'),
            description: t('description'),
            url: `${base}/${locale}/huong-dan`,
            hasPart: guides.map((guide) => ({
              '@type': 'Article',
              headline: guide.title,
              url: `${base}/${locale}/huong-dan/${guide.slug}`,
            })),
          },
          breadcrumbSchema(base, locale, [[tCrumbs('guides'), '/huong-dan']]),
        ]}
      />
      <GuideListPage guides={guides} locale={locale} />
    </>
  );
}
