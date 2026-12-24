import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContactView } from '@/features/contact/components/contact-view';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema, organizationId, organizationSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { searchKeywords } from '@/seo/keywords';
import { pageMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.contact');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/contact',
    title: t('title'),
    description: t('description'),
    keywords: searchKeywords(locale, 'contact'),
  });
}

export default async function ContactPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'pages.contact');
  const tCrumb = textsFor(locale, 'crumbs');
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'ContactPage',
            name: t('schemaName'),
            url: `${base}/${locale}/contact`,
            about: { '@id': organizationId(base) },
          },
          organizationSchema(base, locale),
          breadcrumbSchema(base, locale, [[tCrumb('contact'), '/contact']]),
        ]}
      />
      <ContactView locale={locale} />
    </>
  );
}
