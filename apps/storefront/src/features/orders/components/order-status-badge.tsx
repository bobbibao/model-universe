import { useTranslations } from 'next-intl';
import { isAwaitingPayment, type Order } from '../utils/order';

const BADGE = 'inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold';
const TO_PAY = 'inline-block whitespace-nowrap rounded-full bg-warning/10 px-3 py-1 text-xs font-semibold text-warning';
const TONES = {
  PROCESSING: 'bg-warning/10 text-warning',
  SHIPPED: 'bg-meta-5/10 text-meta-5',
  DELIVERED: 'bg-success/10 text-success',
  CANCELLED: 'bg-danger/10 text-danger',
} as const;

/** Where the order is. One that waits for its money is not being prepared yet. */
export const OrderStatusBadge = ({ order }: { readonly order: Order }) => {
  const t = useTranslations();
  if (isAwaitingPayment(order)) return <span className={TO_PAY}>{t('purchases.state.toPay')}</span>;
  return <span className={`${BADGE} ${TONES[order.status]}`}>{t(`checkout.orderStatus.${order.status}`)}</span>;
};
