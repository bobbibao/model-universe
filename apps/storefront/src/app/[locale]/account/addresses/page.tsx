import { notFound } from 'next/navigation';
import '@/features/account/address-book.css';
import { AddressBookIsland } from '@/features/account/islands/address-book.island';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('addresses');

export default async function AddressBookPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <PageTexts locale={locale} namespaces={['address', 'checkout', 'customerTools', 'refusals']}>
      <AddressBookIsland />
    </PageTexts>
  );
}
