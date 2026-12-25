import { notFound } from 'next/navigation';
import { OrderHistoryIsland } from '@/features/orders/islands/order-history.island';
import { ORDER_TABS } from '@/features/orders/order-tabs';
import { ORDER_TEXTS } from '@/features/orders/order-texts';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { idParam, type PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IOrderHistoryPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('orders');

/** Emails and notices of the shop open one order with `?order=`; `?tab=` opens one part of the list. */
export default async function OrderHistoryPage({ params, searchParams }: IOrderHistoryPageProps) {
  const [{ locale }, { order, tab }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();

  return (
    <PageTexts locale={locale} namespaces={ORDER_TEXTS}>
      <div className="purchases mx-auto max-w-5xl px-4 py-10">
        <h1 className="mb-6 text-3xl font-bold">{textsFor(locale, 'checkout')('historyTitle')}</h1>
        <OrderHistoryIsland
          initialTab={ORDER_TABS.find((value) => value === tab) ?? 'all'}
          initialOrderId={idParam(order)}
        />
      </div>
    </PageTexts>
  );
}
