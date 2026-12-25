import { notFound } from 'next/navigation';
import { OrderHistoryPage } from '@/features/orders/pages/order-history-page';
import { ORDER_TABS } from '@/features/orders/utils/order-tabs';
import { isLocale } from '@/i18n/config';
import { idParam, type PageSearchParams } from '@/lib/utils/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IOrderHistoryPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('orders');

/** Emails and notices of the shop open one order with `?order=`; `?tab=` opens one part of the list. */
export default async function Page({ params, searchParams }: IOrderHistoryPageProps) {
  const [{ locale }, { order, tab }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();

  return (
    <OrderHistoryPage
      locale={locale}
      initialTab={ORDER_TABS.find((value) => value === tab) ?? 'all'}
      initialOrderId={idParam(order)}
    />
  );
}
