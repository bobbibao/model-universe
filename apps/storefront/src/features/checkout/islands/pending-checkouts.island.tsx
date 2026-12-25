'use client';

import { useTranslations } from 'next-intl';
import { clockOf, useSecondsLeft } from '@/features/payment/use-seconds-left';
import { useShopFormat } from '@/lib/use-shop-format';
import type { OpenCheckout } from '../use-open-checkout';
import { PaymentModal } from './open-checkout.island';

/** Above the orders: a checkout that waits for its payment is no order yet. Opening it shows the same QR code. */
export const PendingCheckoutsIsland = ({ checkout }: { readonly checkout: OpenCheckout }) => {
  const t = useTranslations('checkoutPayment');
  const { money } = useShopFormat();
  const { session, isWaiting, isShown, show } = checkout;
  const seconds = useSecondsLeft(session?.expiresAt, session?.serverTime) ?? 0;
  if (!session || !(isWaiting || isShown)) return null;
  const { id, status, upfrontDueVnd, totalVnd } = session;
  const isOpen = status === 'OPEN' && seconds > 0;
  return (
    <section className="pending-checkouts mb-6" aria-labelledby="pending-checkouts">
      <h2 id="pending-checkouts">{t('pendingHeading')}</h2>
      <p className="mu-note">{t('pendingNote')}</p>
      <ul>
        <li className="pending-checkout">
          <span>
            <strong>{t('pendingTitle', { code: `MUC${String(id)}` })}</strong>
            <small>
              {t('pendingDetail', { amount: money(upfrontDueVnd), total: money(totalVnd) })}
              {isOpen ? ` · ${t('timeLeft', { time: clockOf(seconds) })}` : ''}
            </small>
          </span>
          <button type="button" className="mu-button" onClick={show}>
            {t(isOpen ? 'openQr' : 'renew')}
          </button>
        </li>
      </ul>
      {isShown && <PaymentModal session={session} checkout={checkout} />}
    </section>
  );
};
