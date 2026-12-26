import { notFound } from 'next/navigation';
import { HoldsPage } from '@/features/holds/pages/holds-page';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IReservationsPageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('holds');

/** Emails and notices of the shop link to one hold with `?hold=`. */
export default async function Page({ params }: IReservationsPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <HoldsPage locale={locale} />;
}
