import { notFound } from 'next/navigation';
import { BagIsland } from '@/features/checkout/islands/bag.island';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('bag');

export default async function CartPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <PageTexts
      locale={locale}
      namespaces={[
        'address',
        'checkout',
        'checkoutPayment',
        'conditions',
        'contactHub',
        'freeshipProgress',
        'fulfillment',
        'meeting',
        'refusals',
        'tiers',
        'voucherPicker',
        'voucherReasons',
        'voucherTerms',
      ]}
    >
      <BagIsland />
    </PageTexts>
  );
}
