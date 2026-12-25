import { notFound } from 'next/navigation';
import { InventoryPage } from '@/features/partner/pages/inventory-page';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('partnerListings');

export default async function Page({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <InventoryPage locale={locale} />;
}
