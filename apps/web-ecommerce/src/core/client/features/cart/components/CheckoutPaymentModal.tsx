'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Modal from '@/components/Modal/Modal';
import PaymentQr, { useCountdown } from '@/components/Payment/PaymentQr';
import CheckoutApi, { type CheckoutSession } from '@/core/client/api/Checkout';
import { formatVND } from '@/shared/server/utils/utils';

const POLL_MS = 3_000;

// The QR payment of an online checkout: the VietQR to scan with any banking app, the transfer details, a countdown
// until the QR expires, and its locked payment plan. The dialog polls the session;
// once payOS confirms the money the order exists and `onPaid` receives it. Closing the dialog keeps the session open.
export default function CheckoutPaymentModal({
  session: initial,
  open,
  onSession,
  onPaid,
  onClose,
}: {
  session: CheckoutSession;
  open: boolean;
  onSession: (session: CheckoutSession | null) => void;
  onPaid: (orderId: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations('checkoutPayment'),
    locale = useLocale();
  const money = (amount: number) => formatVND(amount, locale);
  const [session, setSession] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const seconds = useCountdown(session.status === 'OPEN' ? session.expiresAt : null, session.serverTime);
  const paidOnce = useRef(false);

  const update = (next: CheckoutSession) => {
    setSession(next);
    onSession(next);
  };
  useEffect(() => setSession(initial), [initial]);

  // Poll the payment while the QR is open (also while the dialog is closed: the order may arrive meanwhile).
  useEffect(() => {
    if (session.status !== 'OPEN' && session.status !== 'PAID') return;
    let active = true;
    const timer = setInterval(() => {
      void CheckoutApi.status(session.id)
        .then((next) => active && update(next))
        .catch(() => undefined);
    }, POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, session.status]);

  useEffect(() => {
    if (session.status === 'COMPLETED' && session.orderId && !paidOnce.current) {
      paidOnce.current = true;
      onPaid(session.orderId);
    }
  }, [session.status, session.orderId, onPaid]);

  const run = async (work: () => Promise<CheckoutSession>) => {
    setBusy(true);
    try {
      update(await work());
    } catch {
      /* The API layer shows the error. */
    } finally {
      setBusy(false);
    }
  };

  const total = session.totalVnd;
  const payment = session.payment;
  const expired =
    session.status === 'EXPIRED' ||
    (session.status === 'OPEN' && ((!!payment && seconds === 0) || !!session.underpaid));
  const row = (label: string, value: string) => (
    <div className="checkout-qr-row" key={label}>
      <dt>{label}</dt>
      <dd>
        <span>{value}</span>
      </dd>
    </div>
  );

  return (
    <Modal open={open} title={t('title')} onClose={onClose} size="lg">
      <div className="checkout-qr" aria-live="polite">
        {session.status === 'OPEN' && !expired && payment && (
          <>
            <PaymentQr payment={payment} seconds={seconds} />
            <aside className="pay-qr-order" aria-label={t('orderHeading')}>
              <div className="pay-qr-order-head">
                <h3>{t('orderHeading')}</h3>
                <span className="pay-qr-plan">{t(session.paymentPlan === 'deposit' ? 'deposit' : 'full')}</span>
              </div>
              <dl>
                {row(t('orderTotal'), money(total))}
                {session.shipping &&
                  row(
                    t('shipping'),
                    `${money(session.shipping.feeVnd)}${session.shipping.carrierName ? ` · ${session.shipping.carrierName}` : ''}`,
                  )}
                <div className="checkout-qr-row is-now">
                  <dt>{t('payNow')}</dt>
                  <dd>
                    <span>{money(payment.amountVnd)}</span>
                  </dd>
                </div>
                {row(t('payLater'), session.balanceVnd > 0 ? money(session.balanceVnd) : t('nothingLater'))}
              </dl>
              <p className="pay-qr-locked">{t('planLocked')}</p>
              <p className="checkout-qr-waiting">
                <span className="checkout-qr-dot" aria-hidden="true" />
                {t('waiting')}
              </p>
            </aside>
          </>
        )}
        {session.status === 'PAID' && <p className="checkout-qr-state">{t('creatingOrder')}</p>}
        {session.status === 'COMPLETED' && <p className="checkout-qr-state">{t('paid')}</p>}
        {expired && (
          <div className="checkout-qr-state">
            <p>{t(session.underpaid ? 'underpaid' : 'expired')}</p>
            <p className="mu-note">{t('restartExpired')}</p>
          </div>
        )}
        {session.status === 'CANCELLED' && <p className="checkout-qr-state">{t('cancelled')}</p>}
        {session.status === 'FAILED' && <p className="checkout-qr-state text-danger">{t('failed')}</p>}
      </div>
      {session.status === 'OPEN' && !expired && (
        <div className="checkout-qr-footer">
          {confirmCancel ? (
            <>
              <span>{t('confirmCancel')}</span>
              <button type="button" className="store-text-link" onClick={() => setConfirmCancel(false)}>
                {t('keepPaying')}
              </button>
              <button
                type="button"
                className="text-danger underline"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const next = await CheckoutApi.cancel(session.id);
                    CheckoutApi.forget();
                    onClose();
                    return next;
                  })
                }
              >
                {t('cancelPayment')}
              </button>
            </>
          ) : (
            <button type="button" className="store-text-link" onClick={() => setConfirmCancel(true)}>
              {t('cancelPayment')}
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
