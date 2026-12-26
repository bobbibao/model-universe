import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServicesPage } from '@/features/services/pages/services-page';
import { serviceQuestions } from '@/features/services/utils/data';
import { getShowcasePhotos } from '@/features/showcase/utils/showcase-photos';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import type { PageSearchParams } from '@/lib/utils/search-params';
import { breadcrumbSchema, faqSchema, serviceSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { searchKeywords } from '@/seo/keywords';
import { pageMetadata } from '@/seo/metadata';

const HERO_PHOTOS = 3;

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.services');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/services',
    title: t('title'),
    description: t('description'),
    keywords: searchKeywords(locale, 'services'),
  });
}

export default async function Page({
  params,
  searchParams,
}: ILocalePageProps & { readonly searchParams: Promise<PageSearchParams> }) {
  const [{ locale }, { tab }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'pages.services');
  const tCrumb = textsFor(locale, 'crumbs');
  const base = getSiteUrl();
  const photos = await getShowcasePhotos(HERO_PHOTOS);

  return (
    <>
      <JsonLdScript
        data={[
          serviceSchema(base, locale, {
            path: '/services',
            name: t('schemaName'),
            serviceType: 'Model kit services',
            description: t('schemaDescription'),
          }),
          faqSchema(serviceQuestions(locale)),
          breadcrumbSchema(base, locale, [[tCrumb('services'), '/services']]),
        ]}
      />
      <ServicesPage locale={locale} photos={photos} initialTab={typeof tab === 'string' ? tab : undefined} />
    </>
  );
}
