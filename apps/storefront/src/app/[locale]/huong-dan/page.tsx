import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuidesListView } from '@/features/guides/components/guides-list-view';
import { GUIDES } from '@/features/guides/data';
import { isLocale } from '@/i18n/config';
import { getSiteUrl } from '@/lib/env';
import { breadcrumbSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { pageMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

const TITLE = 'Hướng Dẫn Mô Hình Lắp Ráp: Chọn Kit, Lắp, Bảo Quản';
const DESCRIPTION =
  'Hướng dẫn cho người chơi mô hình lắp ráp: Gunpla là gì, phân biệt HG/RG/MG/PG, chọn kit đầu tiên, dụng cụ, mua hàng 2hand, kit Trung Quốc và cách bảo quản.';

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/huong-dan',
    title: TITLE,
    description: DESCRIPTION,
  });
}

export default async function GuidesPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const base = getSiteUrl();

  return (
    <>
      <JsonLdScript
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: TITLE,
            description: DESCRIPTION,
            url: `${base}/${locale}/huong-dan`,
            hasPart: GUIDES.map((guide) => ({
              '@type': 'Article',
              headline: guide.title,
              url: `${base}/${locale}/huong-dan/${guide.slug}`,
            })),
          },
          breadcrumbSchema(base, locale, [['Hướng dẫn', '/huong-dan']]),
        ]}
      />
      <GuidesListView locale={locale} guides={GUIDES} />
    </>
  );
}
