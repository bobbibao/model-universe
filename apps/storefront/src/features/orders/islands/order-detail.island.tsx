'use client';

import { Button, Icon, Skeleton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { RefundRequestIsland } from '@/features/requests/islands/refund-request.island';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { useBag } from '@/features/bag/use-bag';
import { OrderReturnsIsland } from '@/features/returns/islands/order-returns.island';
import { OrderReviewsIsland } from '@/features/reviews/islands/order-reviews.island';
import { SectionCard } from '@/features/checkout/components/section-card';
import { Notice } from '@/features/session/components/notice';
import { Link, useRouter } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { OrderAmounts } from '../components/order-amounts';
import { OrderItems } from '../components/order-items';
import { OrderNotices } from '../components/order-notices';
import { OrderProblem } from '../components/order-problem';
import { OrderPlace } from '../components/order-place';
import { OrderProgress } from '../components/order-progress';
import { OrderStateBadge } from '../components/order-state-badge';
import { isAwaitingPayment, meetingOf, orderCode, type Shipment } from '../order';
import { useOrder } from '../use-order';
import { CancelOrderIsland } from './cancel-order.island';
import { ChangeVisitIsland } from './change-visit.island';
import { OrderPaymentIsland } from './order-payment.island';
import { ShipmentTrackingIsland } from './shipment-tracking.island';

const NOT_PICKED_UP: ReadonlySet<Shipment['status']> = new Set(['CREATED', 'AWAITING_PICKUP', 'CANCELLED']);

export const OrderDetailIsland = ({ orderId }: { readonly orderId: number }) => {
  const t = useTranslations('orders');
  const router = useRouter();
  const problemText = useAccountProblem();
  const { money, time } = useShopFormat();
  const { add } = useBag();
  const { order, error, load, setOrder } = useOrder(orderId);
  const [shipments, setShipments] = useState<readonly Shipment[]>();
  const [shipmentsProblem, setShipmentsProblem] = useState<string>();
  const status = order?.status;

  useEffect(() => {
    if (status === undefined) return;
    setShipmentsProblem(undefined);
    answerOf(visitorApi().GET('/api/v1/orders/{orderId}/shipments', { params: { path: { orderId } } })).then(
      setShipments,
      (failure: unknown) => {
        setShipmentsProblem(problemText(failure));
      },
    );
  }, [orderId, status, problemText]);

  if (!order)
    return error === undefined ? (
      <div role="status">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-80 rounded-panel" />
      </div>
    ) : (
      <OrderProblem error={error} onRetry={load} />
    );

  const isPickup = order.fulfillmentMethod === 'DIRECT_MEETING';
  const canCancel =
    order.status === 'PROCESSING' &&
    order.cancelRequest?.status !== 'PENDING' &&
    shipments?.every((shipment) => NOT_PICKED_UP.has(shipment.status)) === true;
  const visitStatus = meetingOf(order)?.status;
  const canChangeVisit =
    order.status === 'PROCESSING' &&
    visitStatus !== undefined &&
    !['COMPLETED', 'NOT_HELD', 'CANCELLED'].includes(visitStatus);
  // The shop pays back by itself to the account that paid; any other account the customer names.
  const isAccountNeeded = order.refundableVnd > 0 && !order.isRefundedToSource;
  const isOver = order.status === 'DELIVERED' || order.status === 'CANCELLED';

  return (
    <div className="space-y-6">
      <SectionCard title={t('orderTitle', { code: orderCode(order.id) })} action={<OrderStateBadge order={order} />}>
        <p className="text-sm text-muted">{t('placedAt', { time: time(order.createdAt) })}</p>
        <div className="mt-5">
          <OrderProgress order={order} shipments={shipments ?? []} />
        </div>
        <div className="mt-5 space-y-3 empty:hidden">
          <OrderNotices order={order} />
          {isAccountNeeded ? (
            <>
              <Notice tone="success">{t('refundNeedsAccount', { amount: money(order.refundableVnd) })}</Notice>
              <RefundRequestIsland
                maxVnd={order.refundableVnd}
                isAmountFixed
                onSend={async (body, requestKey) => {
                  await answerOf(
                    visitorApi().POST('/api/v1/orders/{orderId}/refunds', {
                      params: { path: { orderId }, header: { 'idempotency-key': requestKey } },
                      body,
                    }),
                  );
                  await load();
                }}
              />
            </>
          ) : null}
        </div>
      </SectionCard>

      {isAwaitingPayment(order) ? (
        <SectionCard title={t('payTitle')}>
          <OrderPaymentIsland order={order} onPaid={load} />
        </SectionCard>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {isPickup || (order.status === 'CANCELLED' && shipments?.length === 0) ? null : (
            <SectionCard title={t('trackingTitle')}>
              {shipmentsProblem === undefined ? null : <Notice tone="danger">{shipmentsProblem}</Notice>}
              {shipments ? (
                <ShipmentTrackingIsland orderId={order.id} shipments={shipments} onChange={setShipments} />
              ) : null}
            </SectionCard>
          )}
          <SectionCard title={t('items')}>
            {order.status === 'DELIVERED' ? <OrderReviewsIsland order={order} /> : <OrderItems items={order.items} />}
          </SectionCard>
          {order.status === 'DELIVERED' ? <OrderReturnsIsland order={order} /> : null}
        </div>
        <div className="min-w-0 space-y-6">
          <SectionCard title={t(isPickup ? 'collectAt' : 'deliverTo')}>
            <OrderPlace order={order} />
            {canChangeVisit ? (
              <div className="mt-4">
                <ChangeVisitIsland orderId={order.id} onAsked={() => void load()} />
              </div>
            ) : null}
          </SectionCard>
          <SectionCard title={t('payment')}>
            <OrderAmounts order={order} />
          </SectionCard>
        </div>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <Button asChild variant="secondary">
          <Link href="/order-history">
            <Icon name="chevron-left" size={16} />
            {t('allOrders')}
          </Link>
        </Button>
        {isOver ? (
          <Button
            type="button"
            onClick={() => {
              add(...order.items.map(({ productId, quantity }) => ({ productId, quantity })));
              router.push('/cart');
            }}
          >
            <Icon name="bag" size={17} />
            {t('buyAgain')}
          </Button>
        ) : null}
        {canCancel ? (
          <CancelOrderIsland
            order={order}
            hasWaybill={shipments.some((shipment) => shipment.status !== 'CANCELLED')}
            onCancelled={setOrder}
          />
        ) : null}
      </div>
    </div>
  );
};
