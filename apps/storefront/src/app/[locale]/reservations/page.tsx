import { notFound } from 'next/navigation';
import { ServiceDetailView } from '@/features/services/components/service-detail-view';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('Giữ hàng của tôi', 'My holds');

export default async function ReservationsPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return <ServiceDetailView locale={locale} serviceKey="reserve" />;
}
