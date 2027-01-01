import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { clockOf, useSecondsLeft } from '@/features/payment/hooks/use-seconds-left';
import { useShopFormat } from '@/hooks/use-shop-format';
import type { CheckoutSession } from '../utils/checkout';
import type { OpenCheckout } from '../hooks/use-open-checkout';
import type { IPaymentModalProps } from './payment-modal';

interface ISessionProps {
  readonly session: CheckoutSession;
}

/** Above the bag: how long the payment still waits, to pay it or to give it up. */
export const PendingCheckoutBar = ({ session, checkout }: ISessionProps & { readonly checkout: OpenCheckout }) => {
  const t = useTranslations('checkoutPayment');
  const { money } = useShopFormat();
  const [isAsked, setIsAsked] = useState(false);
  const seconds = useSecondsLeft(session.status === 'OPEN' ? session.expiresAt : null, session.serverTime) ?? 0;
  const { id, upfrontDueVnd, totalVnd } = session;
  return (
    <div className="pending-checkout-bar" role="status">
      <span>
        <strong>{t('pendingTitle', { code: `MUC${String(id)}` })}</strong>
        <small>
          {t('pendingDetail', { amount: money(upfrontDueVnd), total: money(totalVnd) })}
          {seconds > 0 ? ` · ${t('timeLeft', { time: clockOf(seconds) })}` : ''}
        </small>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        {isAsked ? (
          <>
            <span className="text-sm">{t('confirmCancel')}</span>
            <button
              type="button"
              className="store-text-link"
              disabled={checkout.isCancelling}
              onClick={() => {
                setIsAsked(false);
              }}
            >
              {t('keepPaying')}
            </button>
            <button
              type="button"
              className="text-danger underline"
              disabled={checkout.isCancelling}
              onClick={() => {
                void checkout.cancel();
              }}
            >
              {t('cancelPayment')}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="mu-button" disabled={checkout.isCancelling} onClick={checkout.show}>
              {t('openQr')}
            </button>
            <button
              type="button"
              className="store-text-link"
              disabled={checkout.isCancelling}
              onClick={() => {
                setIsAsked(true);
              }}
            >
              {t('cancelPayment')}
            </button>
          </>
        )}
      </span>
    </div>
  );
};

/** Loaded only when the customer opens QR payment so `/cart` does not bundle QR generation eagerly. */
export const PaymentModal = dynamic<IPaymentModalProps>(
  () => import('./payment-modal').then((panel) => panel.PaymentModal),
  { ssr: false },
);
