import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuideDetailPage } from '@/features/guides/pages/guide-detail-page';
import { findGuide, GUIDES } from '@/features/guides/utils/data';
import { isLocale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import { articleSchema, breadcrumbSchema, faqSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { pageMetadata } from '@/seo/metadata';

interface IGuidePageProps {
  readonly params: Promise<{ readonly locale: string; readonly slug: string }>;
}

export function generateStaticParams(): { slug: string }[] {
  return GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: IGuidePageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const guide = findGuide(slug, locale);
  if (!guide) notFound();
  return pageMetadata(getSiteUrl(), {
    locale,
    path: `/huong-dan/${guide.slug}`,
    title: guide.title,
    description: guide.description,
  });
}

export default async function Page({ params }: IGuidePageProps) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const guide = findGuide(slug, locale);
  if (!guide) notFound();
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript
        data={[
          articleSchema(base, locale, guide),
          faqSchema(guide.questions),
          breadcrumbSchema(base, locale, [
            [textsFor(locale, 'crumbs')('guides'), '/huong-dan'],
            [guide.title, `/huong-dan/${guide.slug}`],
          ]),
        ]}
      />
      <GuideDetailPage guide={guide} locale={locale} />
    </>
  );
}
