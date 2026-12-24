import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { AssistantView } from '@/features/assistant/components/assistant-view';
import { isLocale, localizePath } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl, getStorefrontEnv } from '@/lib/env';
import { breadcrumbSchema } from '@/seo/json-ld';
import { JsonLdScript } from '@/seo/json-ld-script';
import { pageMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = textsFor(locale, 'pages.assistant');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: '/assistant',
    title: t('title'),
    description: t('description'),
  });
}

export default async function AssistantPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (!getStorefrontEnv().hasAssistant) redirect(localizePath(locale, '/cua-hang'));
  const crumb = [textsFor(locale, 'crumbs')('assistant'), '/assistant'] as const;

  return (
    <>
      <JsonLdScript data={[breadcrumbSchema(getSiteUrl(), locale, [crumb])]} />
      <AssistantView locale={locale} />
    </>
  );
}
