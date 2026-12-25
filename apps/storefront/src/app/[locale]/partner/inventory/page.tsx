import { notFound } from 'next/navigation';
import { InventoryView } from '@/features/partner/components/inventory-view';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('partnerListings');

export default async function PartnerInventoryPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <InventoryView locale={locale} />;
}
