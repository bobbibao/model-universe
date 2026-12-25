'use client';

import { Button, EmptyState, Icon, Skeleton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { CheckoutSession } from '@/features/checkout/checkout';
import { SectionCard } from '@/features/checkout/components/section-card';
import { trackPurchase } from '@/features/consent/tracking';
import { useTakeOrdered } from '@/features/bag/use-take-ordered';
import { Link, useRouter } from '@/i18n/navigation';
import { usePolling } from '@/lib/use-polling';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { thankYouPath } from '@/features/checkout/use-open-checkout';
import { OrderAmounts } from '../components/order-amounts';
import { OrderItems } from '../components/order-items';
import { OrderProblem } from '../components/order-problem';
import { OrderPlace } from '../components/order-place';
import { isAwaitingPayment, orderCode } from '../order';
import { useOrder } from '../use-order';
import { OrderPaymentIsland } from './order-payment.island';

const ASK_INTERVAL_MS = 3000;

const PlacedOrder = ({ orderId }: { readonly orderId: number }) => {
  const t = useTranslations('orders');
  const { order, error, load } = useOrder(orderId);
  useEffect(() => {
    if (order) trackPurchase(order);
  }, [order]);
  if (!order)
    return error === undefined ? (
      <Skeleton className="h-80 rounded-panel" />
    ) : (
      <OrderProblem error={error} onRetry={load} />
    );

  const isPickup = order.fulfillmentMethod === 'DIRECT_MEETING';
  const isDue = isAwaitingPayment(order);
  return (
    <div className="space-y-6">
      <div className="rounded-panel border border-ivory-line bg-surface p-6 text-center shadow-mu-sm sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Icon name="check" size={26} />
        </span>
        <h1 className="mt-4 text-title-md font-semibold tracking-tight text-navy-950">{t('thanksTitle')}</h1>
        <p className="mt-2 text-sm text-ink">{t('thanksCode', { code: orderCode(order.id) })}</p>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted">
          {t(isDue ? 'nextUnpaid' : isPickup ? 'nextPickup' : 'nextCourier')}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href={`/order-history?order=${String(order.id)}`}>{t('followOrder')}</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/cua-hang">{t('browse')}</Link>
          </Button>
        </div>
      </div>
      {isDue ? (
        <SectionCard title={t('payTitle')}>
          <OrderPaymentIsland order={order} onPaid={load} />
        </SectionCard>
      ) : null}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionCard title={t('items')}>
          <OrderItems items={order.items} />
        </SectionCard>
        <div className="space-y-6">
          <SectionCard title={t(isPickup ? 'collectAt' : 'deliverTo')}>
            <OrderPlace order={order} />
          </SectionCard>
          <SectionCard title={t('payment')}>
            <OrderAmounts order={order} />
          </SectionCard>
        </div>
      </div>
    </div>
  );
};

interface IReturnedCheckoutProps {
  readonly sessionId: number;
  readonly hasGivenUp: boolean;
}

/** The payment page sent the customer back: the order exists once the bank has confirmed the transfer. */
const ReturnedCheckout = ({ sessionId, hasGivenUp }: IReturnedCheckoutProps) => {
  const t = useTranslations('orders');
  const router = useRouter();
  const takeOrdered = useTakeOrdered();
  const [session, setSession] = useState<CheckoutSession>();
  const [error, setError] = useState<unknown>();
  const isWaiting = !session || session.status === 'OPEN' || session.status === 'PAID';

  const ask = async (): Promise<void> => {
    const params = { path: { sessionId } };
    const answer = await answerOf(visitorApi().GET('/api/v1/checkout/sessions/{sessionId}', { params }));
    setSession(answer);
    if (answer.orderId === null) return;
    void takeOrdered(answer.orderId);
    router.replace(thankYouPath(answer.orderId));
  };
  useEffect(() => {
    ask().catch(setError);
    // Once; the polling goes on.
  }, [sessionId]);
  usePolling(ask, ASK_INTERVAL_MS, isWaiting && error === undefined);

  if (error !== undefined) return <OrderProblem error={error} />;
  const hasStopped = session?.status === 'OPEN' && hasGivenUp;
  const key = hasStopped ? 'returnedUnpaid' : isWaiting ? 'returnedWaiting' : 'returnedClosed';
  return (
    <div role="status">
      <EmptyState
        iconName={isWaiting ? 'clock' : 'alert'}
        title={t(`${key}Title`)}
        description={t(key)}
        action={
          <Button asChild variant={isWaiting && !hasStopped ? 'secondary' : 'primary'}>
            <Link href="/cart">{t('backToBag')}</Link>
          </Button>
        }
      />
    </div>
  );
};

export interface IThankYouIslandProps {
  readonly orderId: number | null;
  readonly sessionId: number | null;
  readonly hasGivenUp: boolean;
}

export const ThankYouIsland = ({ orderId, sessionId, hasGivenUp }: IThankYouIslandProps) => {
  if (orderId !== null) return <PlacedOrder orderId={orderId} />;
  if (sessionId !== null) return <ReturnedCheckout sessionId={sessionId} hasGivenUp={hasGivenUp} />;
  return <OrderProblem />;
};
