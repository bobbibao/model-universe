'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Modal } from '@/components/modal';
import { PaymentQr } from '@/features/payment/components/payment-qr';
import { clockOf, useSecondsLeft } from '@/features/payment/hooks/use-seconds-left';
import { useShopFormat } from '@/lib/use-shop-format';
import type { CheckoutSession } from '../utils/checkout';
import type { OpenCheckout } from '../hooks/use-open-checkout';

interface ISessionProps {
  readonly session: CheckoutSession;
}

const useSessionSeconds = ({ status, expiresAt, serverTime }: CheckoutSession): number | null =>
  useSecondsLeft(status === 'OPEN' ? expiresAt : null, serverTime);

/** Above the bag: how long the payment still waits, to pay it or to give it up. */
export const PendingCheckoutBar = ({ session, checkout }: ISessionProps & { readonly checkout: OpenCheckout }) => {
  const t = useTranslations('checkoutPayment');
  const { money } = useShopFormat();
  const seconds = useSessionSeconds(session) ?? 0;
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
      <span className="flex flex-wrap gap-2">
        <button type="button" className="mu-button" onClick={checkout.show}>
          {t('openQr')}
        </button>
        <button
          type="button"
          className="store-text-link"
          onClick={() => {
            void checkout.cancel();
          }}
        >
          {t('cancelPayment')}
        </button>
      </span>
    </div>
  );
};

interface IRowProps {
  readonly label: string;
  readonly value: string;
  readonly tone?: 'total' | 'now';
}

const Row = ({ label, value, tone }: IRowProps) => (
  <div className={`checkout-qr-row${tone ? ` is-${tone}` : ''}`}>
    <dt>{label}</dt>
    <dd>
      <span>{value}</span>
    </dd>
  </div>
);

/** How the total comes about, and what of it is paid now and later. */
const SessionOrder = ({ session, dueVnd }: ISessionProps & { readonly dueVnd: number }) => {
  const t = useTranslations('checkoutPayment');
  const { money } = useShopFormat();
  const { paymentPlan, subtotalVnd, discountVnd, shippingFeeVnd, shippingDiscountVnd, carrierName } = session;
  const { totalVnd, balanceVnd } = session;
  const shippingVnd = Math.max(0, shippingFeeVnd - shippingDiscountVnd);
  return (
    <aside className="pay-qr-order" aria-label={t('orderHeading')}>
      <div className="pay-qr-order-head">
        <h3>{t('orderHeading')}</h3>
        <span className="pay-qr-plan">{t(paymentPlan)}</span>
      </div>
      <dl>
        <Row label={t('merchandise')} value={money(subtotalVnd)} />
        {discountVnd > 0 && <Row label={t('discountLine')} value={`−${money(discountVnd)}`} />}
        <Row
          label={carrierName ? t('shippingBy', { carrier: carrierName }) : t('shipping')}
          value={shippingVnd > 0 ? money(shippingVnd) : t('shippingFree')}
        />
        <Row label={t('grandTotal')} value={money(totalVnd)} tone="total" />
        <Row label={t('transferNow')} value={money(dueVnd)} tone="now" />
        <Row label={t('courierCollects')} value={balanceVnd > 0 ? money(balanceVnd) : t('nothingLater')} />
      </dl>
      {balanceVnd > 0 && (
        <p className="pay-qr-locked">
          {t('splitNote', { now: money(dueVnd), total: money(totalVnd), later: money(balanceVnd) })}
        </p>
      )}
      <p className="checkout-qr-waiting">
        <span className="checkout-qr-dot" aria-hidden="true" />
        {t('waiting')}
      </p>
    </aside>
  );
};

const STATE_TEXTS = { PAID: 'creatingOrder', COMPLETED: 'paid', CANCELLED: 'cancelled', FAILED: 'failed' } as const;

interface ISessionBodyProps extends ISessionProps {
  readonly seconds: number | null;
  readonly isExpired: boolean;
}

const SessionBody = ({ session, seconds, isExpired }: ISessionBodyProps) => {
  const t = useTranslations('checkoutPayment');
  const { status, payment, underpaid } = session;
  if (isExpired)
    return (
      <div className="checkout-qr-state">
        <p>{t(underpaid ? 'underpaid' : 'expired')}</p>
        <p className="mu-note">{t('restartExpired')}</p>
      </div>
    );
  if (status !== 'OPEN' && status !== 'EXPIRED')
    return <p className={`checkout-qr-state${status === 'FAILED' ? ' text-danger' : ''}`}>{t(STATE_TEXTS[status])}</p>;
  if (!payment || seconds === null) return null;
  return (
    <>
      <PaymentQr payment={payment} seconds={seconds} />
      <SessionOrder session={session} dueVnd={payment.amountVnd} />
    </>
  );
};

/** The QR payment of the open checkout. Closing it keeps the payment waiting. */
export const PaymentModal = ({ session, checkout }: ISessionProps & { readonly checkout: OpenCheckout }) => {
  const t = useTranslations('checkoutPayment');
  const [isAsked, setIsAsked] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const seconds = useSessionSeconds(session);
  const { status, payment, underpaid } = session;
  const isOpen = status === 'OPEN';
  const isExpired = status === 'EXPIRED' || (isOpen && ((payment !== null && seconds === 0) || underpaid !== null));

  const cancel = async (): Promise<void> => {
    setIsBusy(true);
    await checkout.cancel();
    setIsBusy(false);
  };

  return (
    <Modal title={t('title')} onClose={checkout.hide} size="lg">
      <div className="checkout-qr" aria-live="polite">
        <SessionBody {...{ session, seconds, isExpired }} />
      </div>
      {isOpen && !isExpired && (
        <div className="checkout-qr-footer">
          {isAsked ? (
            <>
              <span>{t('confirmCancel')}</span>
              <button
                type="button"
                className="store-text-link"
                onClick={() => {
                  setIsAsked(false);
                }}
              >
                {t('keepPaying')}
              </button>
              <button
                type="button"
                className="text-danger underline"
                disabled={isBusy}
                onClick={() => {
                  void cancel();
                }}
              >
                {t('cancelPayment')}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="store-text-link"
              onClick={() => {
                setIsAsked(true);
              }}
            >
              {t('cancelPayment')}
            </button>
          )}
        </div>
      )}
    </Modal>
  );
};
