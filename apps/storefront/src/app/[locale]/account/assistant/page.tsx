import { notFound, redirect } from 'next/navigation';
import { MemoryPage } from '@/features/assistant/pages/memory-page';
import { isLocale, localizePath } from '@/i18n/config';
import { getStorefrontEnv } from '@/lib/shop/env';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('assistantMemory');

export default async function Page({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (!getStorefrontEnv().hasAssistant) redirect(localizePath(locale, '/user-profile'));

  return <MemoryPage locale={locale} />;
}
