import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuidesListView } from '@/features/guides/components/guides-list-view';
import { guidesIn } from '@/features/guides/data';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/env';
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

export default async function GuidesPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const base = getSiteUrl();
  const t = textsFor(locale, 'pages.guides');
  const guides = guidesIn(locale);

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
          breadcrumbSchema(base, locale, [[textsFor(locale, 'crumbs')('guides'), '/huong-dan']]),
        ]}
      />
      <GuidesListView locale={locale} guides={guides} />
    </>
  );
}
