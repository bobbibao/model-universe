import { notFound } from 'next/navigation';
import { ConsentPage } from '@/features/connections/pages/consent-page';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IAllowPageProps {
  readonly params: Promise<{ readonly locale: string; readonly id: string }>;
}

export const generateMetadata = localizedPrivateMetadata('connections');

export default async function Page({ params }: IAllowPageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();

  return <ConsentPage locale={locale} requestId={id} />;
}
