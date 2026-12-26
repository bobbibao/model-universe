import { useTranslations } from 'next-intl';
import type { Order } from '../utils/order';

const useCancelReason = ({ cancelReason, cancelledBy, cancelNote }: Order): string | null => {
  const t = useTranslations('cancellation');
  if (cancelReason === null) return null;
  const by = t(`by.${cancelledBy ?? 'staff'}`);
  // Staff who cancel because the customer asked agree to a request.
  const isAgreed = cancelReason === 'customer_request' && cancelledBy !== 'customer';
  const text = isAgreed ? t('requestAccepted') : t('cancelledBecause', { by, reason: t(`reasons.${cancelReason}`) });
  return cancelNote ? `${text} – ${cancelNote}` : text;
};

/** Why the order was cancelled, or what became of the wish to cancel it. */
export const OrderNotices = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('cancellation');
  const cancelled = useCancelReason(order);
  const { status, cancelRequest } = order;
  return (
    <>
      {status === 'CANCELLED' && cancelled !== null && <p className="order-card-notice">{cancelled}</p>}
      {cancelRequest?.status === 'PENDING' && (
        <p className="order-card-notice" role="status">
          {t('requestPending')}
        </p>
      )}
      {status === 'PROCESSING' && cancelRequest?.status === 'REJECTED' && (
        <p className="order-card-notice">{t('requestRejected', { note: cancelRequest.decisionNote ?? '' })}</p>
      )}
    </>
  );
};
