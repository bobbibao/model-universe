import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { idParam } from '@/lib/utils/search-params';
import { OrderHistory } from './order-history';

/** The orders inside the page of the account; `?order=` opens one, as on their own page. */
export const EmbeddedOrders = () => {
  const t = useTranslations('checkout');
  const orderId = idParam(useSearchParams().get('order') ?? undefined);
  return (
    <div className="purchases mx-auto max-w-5xl px-4 py-10">
      <h2 className="mb-6 text-3xl font-bold">{t('historyTitle')}</h2>
      <OrderHistory initialTab="all" initialOrderId={orderId} isEmbedded />
    </div>
  );
};
