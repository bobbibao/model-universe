import { useTranslations } from 'next-intl';
import { type Order, placeOf } from '../utils/order';

const usePaymentText = ({ paymentSource, paymentStatus }: Order): string => {
  const t = useTranslations('checkout');
  const tPurchases = useTranslations('purchases');
  const sources: Readonly<Record<string, string>> = {
    CASH: tPurchases('cashPayment'),
    BANK_TRANSFER: t('bankTransfer'),
    TRANSFER_PLUS_COD: t('mixedPayment'),
  };
  return `${sources[paymentSource ?? ''] ?? t('cod')} · ${t(`paymentStatus.${paymentStatus}`)}`;
};

/** Who gets the order, where, and how it is paid. */
export const OrderContact = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('checkout');
  const paymentText = usePaymentText(order);
  const { recipientName, phone, note, status } = order;
  return (
    <div>
      <h3 className="font-semibold">{t('shippingTitle')}</h3>
      <p className="mu-note">
        {recipientName}
        <br />
        {phone}
        <br />
        {placeOf(order)}
      </p>
      {note && (
        <p className="mu-note whitespace-pre-line">
          {t('note')}: {note}
        </p>
      )}
      {status !== 'CANCELLED' && <p className="mu-note">{paymentText}</p>}
    </div>
  );
};
