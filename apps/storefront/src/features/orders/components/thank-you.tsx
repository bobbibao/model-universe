'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useTakeOrdered } from '@/features/bag/hooks/use-take-ordered';
import type { CheckoutSession } from '@/features/checkout/utils/checkout';
import { thankYouPath } from '@/features/checkout/hooks/use-open-checkout';
import { trackPurchase } from '@/features/consent/utils/tracking';
import { useRequiredAccount } from '@/features/session/hooks/use-required-account';
import { Link, useRouter } from '@/i18n/navigation';
import { usePolling } from '@/hooks/use-polling';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { IOrderView } from '../utils/order';
import { readOrder } from '../utils/read-order';
import { PlacedOrderPanel } from './placed-order-panel';

const ASK_INTERVAL_MS = 3000;

type SessionStatus = CheckoutSession['status'];

/** The order of this page; `null` when the customer has none with this number. */
const usePlacedOrder = (orderId: number | null) => {
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [order, setOrder] = useState<IOrderView | null>();

  const load = useCallback(async (): Promise<void> => {
    if (orderId === null) return;
    setOrder((current) => (current?.id === orderId ? current : undefined));
    try {
      const placed = await readOrder(orderId);
      setOrder(placed);
      trackPurchase(placed);
    } catch (error) {
      setOrder((current) => (current?.id === orderId ? current : null));
      notify({ tone: 'danger', title: problemText(error) });
    }
  }, [orderId, notify, problemText]);

  useEffect(() => {
    void load();
  }, [load]);

  return { order, load };
};

/** Back from the payment page: the order exists once the bank has confirmed the transfer. */
const useReturnedCheckout = (sessionId: number | null) => {
  const router = useRouter();
  const takeOrdered = useTakeOrdered();
  const [status, setStatus] = useState<SessionStatus>();
  const [hasFailed, setHasFailed] = useState(false);
  const isWaiting =
    sessionId !== null && !hasFailed && (status === undefined || status === 'OPEN' || status === 'PAID');
  const latest = useRef({ router, takeOrdered });
  useEffect(() => {
    latest.current = { router, takeOrdered };
  }, [router, takeOrdered]);

  const ask = useCallback(async (): Promise<void> => {
    if (sessionId === null) return;
    const params = { path: { sessionId } };
    const answer = await answerOf(visitorApi().GET('/api/v1/checkout/sessions/{sessionId}', { params }));
    setHasFailed(false);
    setStatus(answer.status);
    if (answer.orderId === null) return;
    void latest.current.takeOrdered(answer.orderId);
    latest.current.router.replace(thankYouPath(answer.orderId));
  }, [sessionId]);

  const check = useCallback(async (): Promise<void> => {
    if (sessionId === null) return;
    setHasFailed(false);
    try {
      await ask();
    } catch {
      setHasFailed(true);
    }
  }, [sessionId, ask]);

  useEffect(() => {
    void check();
  }, [check]);
  usePolling(ask, ASK_INTERVAL_MS, isWaiting);
  return { status, hasFailed, retry: check };
};

const returnedKey = (status: SessionStatus, hasGivenUp: boolean) => {
  if (status === 'OPEN' || status === 'PAID') return hasGivenUp ? 'returnCancelled' : 'returnWaiting';
  return status === 'FAILED' ? 'failed' : 'returnClosed';
};

export interface IThankYouProps {
  readonly orderId: number | null;
  readonly sessionId: number | null;
  /** What the payment page said when it sent the customer back. */
  readonly outcome: string | undefined;
}

const Waiting = () => {
  const t = useTranslations('checkout.thanks');
  return <span className="thanks-spinner animate-spin" aria-label={t('loading')} />;
};

const OwnOrder = ({ orderId, sessionId, outcome }: IThankYouProps) => {
  const t = useTranslations('checkout');
  const tCommon = useTranslations('common');
  const tPayment = useTranslations('checkoutPayment');
  const { order, load } = usePlacedOrder(orderId);
  const session = useReturnedCheckout(orderId === null ? sessionId : null);
  if (order) return <PlacedOrderPanel order={order} outcome={outcome} onPaid={load} />;

  const { status, hasFailed } = session;
  const isLoading =
    !hasFailed && status === undefined && (sessionId !== null || (orderId !== null && order === undefined));
  return (
    <div className="thanks-hero is-waiting">
      {isLoading ? (
        <Waiting />
      ) : (
        <>
          <h1>{status || hasFailed ? tPayment('returnTitle') : t('historyTitle')}</h1>
          {!status && !hasFailed && <p role="alert">{t('validationOrder')}</p>}
        </>
      )}
      {!isLoading && !status && !hasFailed && (
        <div className="thanks-status">
          {orderId !== null && (
            <button
              type="button"
              className="mu-button"
              onClick={() => {
                void load();
              }}
            >
              {tCommon('retry')}
            </button>
          )}
          <Link href="/order-history" className={orderId !== null ? 'mu-button-secondary' : 'mu-button'}>
            {t('history')}
          </Link>
        </div>
      )}
      {hasFailed && (
        <div className="thanks-status" role="alert">
          <p>{tCommon('error')}</p>
          <button
            type="button"
            className="mu-button"
            onClick={() => {
              void session.retry();
            }}
          >
            {tCommon('retry')}
          </button>
          <Link href="/cart" className="mu-button-secondary">
            {tPayment('backToCart')}
          </Link>
        </div>
      )}
      {status && (
        <div className="thanks-status" role="status">
          <p>{tPayment(returnedKey(status, outcome === 'cancel'))}</p>
          <Link href="/cart" className="mu-button">
            {tPayment('backToCart')}
          </Link>
        </div>
      )}
    </div>
  );
};

/** Where a placed order and the payment page lead. */
export const ThankYou = (props: IThankYouProps) =>
  useRequiredAccount() ? (
    <OwnOrder {...props} />
  ) : (
    <div className="thanks-hero is-waiting">
      <Waiting />
    </div>
  );
