import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PartsPage } from '@/features/parts/pages/parts-page';
import { getPartFilterChoices, listParts } from '@/features/parts/utils/data';
import { PARTS_PATH, parsePartSearch, toPartListQuery } from '@/features/parts/utils/search';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import type { PageSearchParams } from '@/lib/utils/search-params';
import { breadcrumbSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { pageMetadata } from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

interface IPartsRouteProps extends ILocalePageProps {
  readonly searchParams: Promise<PageSearchParams>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.parts');
  return pageMetadata(getSiteUrl(), { locale, path: PARTS_PATH, title: t('title'), description: t('description') });
}

export default async function Page({ params, searchParams }: IPartsRouteProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const search = parsePartSearch(await searchParams);
  const [choices, parts] = await Promise.all([
    getPartFilterChoices(),
    // The page says that it has no answer and tries again.
    listParts(toPartListQuery(search)).catch(() => null),
  ]);

  return (
    <>
      <JsonLdScript
        data={[breadcrumbSchema(getSiteUrl(), locale, [[textsFor(locale, 'crumbs')('parts'), PARTS_PATH]])]}
      />
      <PageTexts locale={locale} namespaces={['parts']}>
        <PartsPage choices={choices} search={search} parts={parts} />
      </PageTexts>
    </>
  );
}
