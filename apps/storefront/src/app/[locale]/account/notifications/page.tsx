import { notFound } from 'next/navigation';
import { NoticesPage } from '@/features/notices/pages/notices-page';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('notices');

export default async function Page({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return <NoticesPage locale={locale} />;
}
