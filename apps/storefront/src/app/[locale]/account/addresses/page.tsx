import { notFound } from 'next/navigation';
import { AccountPageView } from '@/features/account/components/account-page-view';
import { AddressBookIsland } from '@/features/account/islands/address-book.island';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('addresses');

export default async function AddressBookPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <AccountPageView locale={locale} namespaces={['customerTools', 'common']}>
      <AddressBookIsland />
    </AccountPageView>
  );
}
