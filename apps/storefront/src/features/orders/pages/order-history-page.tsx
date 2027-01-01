import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { type IOrderHistoryProps, OrderHistory } from '../components/order-history';
import { ORDER_TEXTS } from '../utils/order-texts';

export interface IOrderHistoryPageProps extends IOrderHistoryProps {
  readonly locale: Locale;
}

export const OrderHistoryPage = ({ locale, ...history }: IOrderHistoryPageProps) => (
  <PageTexts locale={locale} namespaces={ORDER_TEXTS}>
    <div className="purchases mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-bold">{textsFor(locale, 'checkout')('historyTitle')}</h1>
      <OrderHistory {...history} />
    </div>
  </PageTexts>
);
