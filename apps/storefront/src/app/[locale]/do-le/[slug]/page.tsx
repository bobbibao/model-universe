import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { shopTerms } from '@/features/catalog/utils/shop-terms';
import { getFreeShipping } from '@/features/promotions/utils/data';
import { PartDetailPage } from '@/features/parts/pages/part-detail-page';
import { getPart, type PartView } from '@/features/parts/utils/data';
import { partPath, PARTS_PATH } from '@/features/parts/utils/search';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import { breadcrumbSchema, organizationId, RETURN_POLICY } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { pageMetadata } from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface IPartRouteProps {
  readonly params: Promise<{ readonly locale: string; readonly slug: string }>;
}

const partOf = async ({ params }: IPartRouteProps) => {
  const { locale, slug } = await params;
  const part = await getPart(slug);
  if (!part) notFound();
  // Somebody came with its id.
  if (part.slug !== slug) permanentRedirect(`/${locale}${partPath(part.slug)}`);
  return { locale, part };
};

const absolute = (url: string): string => (/^https?:\/\//.test(url) ? url : `${getSiteUrl()}${url}`);

const describe = (locale: string, { name, models, description }: PartView): string => {
  const t = textsFor(locale, 'pages.parts');
  const fits = models.map((model) => model.name).join(', ');
  return (
    [description, fits ? t('partDescription', { name, models: fits }) : t('partAlone', { name })].find(Boolean) ?? name
  );
};

export async function generateMetadata(props: IPartRouteProps): Promise<Metadata> {
  const { locale, part } = await partOf(props);
  return pageMetadata(getSiteUrl(), {
    locale,
    path: partPath(part.slug),
    title: part.name,
    description: describe(locale, part),
    image: { url: absolute(part.imageUrl), alt: part.name },
  });
}

export default async function Page(props: IPartRouteProps) {
  const { locale, part } = await partOf(props);
  if (!isLocale(locale)) notFound();
  const base = getSiteUrl();
  const { name, sku, slug, stock, salePriceVnd, condition } = part;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    ...{ name, sku, description: describe(locale, part) },
    image: [...new Set([part.imageUrl, ...part.images])].map(absolute),
    ...(part.category && { category: part.category.name }),
    offers: {
      '@type': 'Offer',
      url: `${base}/${locale}${partPath(slug)}`,
      priceCurrency: 'VND',
      price: salePriceVnd,
      availability: `https://schema.org/${stock > 0 ? 'InStock' : 'OutOfStock'}`,
      itemCondition: `https://schema.org/${condition.isNew ? 'NewCondition' : part.defect ? 'DamagedCondition' : 'UsedCondition'}`,
      seller: { '@id': organizationId(base) },
      hasMerchantReturnPolicy: RETURN_POLICY,
    },
  };
  const crumbs = breadcrumbSchema(base, locale, [
    [textsFor(locale, 'crumbs')('parts'), PARTS_PATH],
    [name, partPath(slug)],
  ]);

  return (
    <>
      <JsonLdScript data={[schema, crumbs]} />
      <PageTexts locale={locale} namespaces={['parts', 'experience']}>
        <PartDetailPage part={part} terms={shopTerms(locale, await getFreeShipping(), salePriceVnd)} />
      </PageTexts>
    </>
  );
}
