import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DealsPage } from '@/features/promotions/pages/deals-page';
import { getPromotions } from '@/features/promotions/utils/data';
import { listSaleEvents } from '@/features/sales/utils/data';
import { getShowcasePhotos } from '@/features/showcase/utils/showcase-photos';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import { breadcrumbSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { searchKeywords } from '@/seo/keywords';
import { pageMetadata } from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.deals');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/uu-dai',
    title: t('title'),
    description: t('description'),
    keywords: searchKeywords(locale, 'deals'),
  });
}

export default async function Page({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const tCrumb = textsFor(locale, 'crumbs');
  const base = getSiteUrl();
  // Each part of the page is worth showing without the other.
  const [promotions, events, [photo]] = await Promise.all([
    getPromotions().catch(() => null),
    listSaleEvents().catch(() => []),
    getShowcasePhotos(1),
  ]);

  return (
    <>
      <JsonLdScript data={[breadcrumbSchema(base, locale, [[tCrumb('deals'), '/uu-dai']])]} />
      <DealsPage
        locale={locale}
        promotions={promotions}
        events={events}
        renderedAt={new Date().toISOString()}
        photo={photo}
      />
    </>
  );
}
