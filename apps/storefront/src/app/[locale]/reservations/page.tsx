import { notFound } from 'next/navigation';
import { HoldView } from '@/features/holds/components/hold-view';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IReservationsPageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('holds');

/** Emails and notices of the shop link to one hold with `?hold=`. */
export default async function ReservationsPage({ params }: IReservationsPageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <HoldView locale={locale} />;
}
