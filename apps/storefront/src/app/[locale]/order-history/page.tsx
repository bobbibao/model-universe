import { notFound } from 'next/navigation';
import { AccountPageView } from '@/features/account/components/account-page-view';
import { OrderDetailIsland } from '@/features/orders/islands/order-detail.island';
import { OrderListIsland } from '@/features/orders/islands/order-list.island';
import { isLocale } from '@/i18n/config';
import { idParam, type PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IOrderHistoryPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('orders');

/** Emails and notices of the shop link to one order with `?order=`. */
export default async function OrderHistoryPage({ params, searchParams }: IOrderHistoryPageProps) {
  const [{ locale }, { order }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const orderId = idParam(order);

  return (
    <AccountPageView
      locale={locale}
      namespaces={['conditions', 'orders', 'payment', 'requests', 'returns', 'reviews', 'visit']}
    >
      {orderId === null ? <OrderListIsland /> : <OrderDetailIsland key={orderId} orderId={orderId} />}
    </AccountPageView>
  );
}
