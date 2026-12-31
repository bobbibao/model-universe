import { useTranslations } from 'next-intl';
import { PaymentQr } from '@/features/payment/components/payment-qr';
import { clockOf, useSecondsLeft } from '@/features/payment/hooks/use-seconds-left';
import { usePolling } from '@/hooks/use-polling';
import { useShownTime } from '@/hooks/use-shown-time';
import { TransferInstructions } from './transfer-instructions';
import type { Order, OrderPayment } from '../utils/order';
import { useOrderPayment } from '../hooks/use-order-payment';

const ASK_INTERVAL_MS = 4000;
const HOUR_SECONDS = 3600;

interface IOnlinePaymentProps {
  readonly order: Order;
  readonly payment: OrderPayment;
  readonly isOpening: boolean;
  readonly onOpen: () => void;
  readonly onAsk: () => Promise<void>;
}

/** The QR code of an order with its countdown. A new code is made only when the customer asks for one. */
const OnlinePayment = ({ order, payment, isOpening, onOpen, onAsk }: IOnlinePaymentProps) => {
  const t = useTranslations('checkoutPayment');
  const { dateTime } = useShownTime();
  const { link, paymentDueAt } = payment;
  const seconds = useSecondsLeft(link?.expiresAt, link?.serverTime);
  const dueSeconds = useSecondsLeft(paymentDueAt, link?.serverTime);
  const isShown = link !== null && seconds !== 0;
  usePolling(onAsk, ASK_INTERVAL_MS, isShown);

  if (Date.parse(paymentDueAt) <= Date.now())
    return (
      <section className="order-payment-qr">
        <p>{t('orderOverdue')}</p>
      </section>
    );
  const titleId = `order-pay-${String(order.id)}`;
  const isLastHour = dueSeconds !== null && dueSeconds > 0 && dueSeconds < HOUR_SECONDS;
  return (
    <section className="order-payment-qr" aria-labelledby={titleId}>
      <h3 id={titleId}>{t(order.paymentPlan === 'full' ? 'orderDueFull' : 'orderDueDeposit')}</h3>
      <p className="mu-note">
        {t('orderDeadline', { time: dateTime(paymentDueAt) })}
        {isLastHour ? ` · ${t('timeLeft', { time: clockOf(dueSeconds) })}` : ''}
      </p>
      {isShown ? (
        <div className="checkout-qr">
          <PaymentQr payment={link} seconds={seconds ?? 0} />
          <p className="checkout-qr-waiting">
            <span className="checkout-qr-dot" aria-hidden="true" />
            {t('waitingOrder')}
          </p>
        </div>
      ) : (
        <>
          <p className="mu-note">{t(link ? 'expiredOrder' : 'noQrYet')}</p>
          <button type="button" className="mu-button mt-2" disabled={isOpening} onClick={onOpen}>
            {t('showQr')}
          </button>
        </>
      )}
    </section>
  );
};

export interface IOrderPaymentPanelProps {
  readonly order: Order;
  /** The money arrived: the order says something else now. */
  readonly onPaid: () => Promise<void>;
}

/** What an order still needs before the shop ships it: a QR code while online payment is on, else a transfer by hand. */
export const OrderPaymentPanel = ({ order, onPaid }: IOrderPaymentPanelProps) => {
  const tCommon = useTranslations('common');
  const { payment, isDue, isLoading, hasFailed, isOpening, reload, check, openLink } = useOrderPayment(order);
  if (!isDue) return null;
  if (!payment) {
    if (hasFailed)
      return (
        <section className="order-payment-qr" role="alert">
          <p className="text-sm text-danger">{tCommon('error')}</p>
          <button
            type="button"
            className="mu-button mt-2"
            onClick={() => {
              void reload();
            }}
          >
            {tCommon('retry')}
          </button>
        </section>
      );
    return isLoading ? (
      <section className="order-payment-qr">
        <p className="mu-note" role="status">
          {tCommon('loading')}
        </p>
      </section>
    ) : null;
  }
  if (!payment.onlinePayment) return <TransferInstructions order={order} payment={payment} />;
  return (
    <OnlinePayment
      order={order}
      payment={payment}
      isOpening={isOpening}
      onOpen={() => {
        void openLink();
      }}
      onAsk={async () => {
        if (await check()) await onPaid();
      }}
    />
  );
};
