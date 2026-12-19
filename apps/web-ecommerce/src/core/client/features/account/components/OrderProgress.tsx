'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Order } from '@/shared/types/order';

type Step = { key: string; at: string | null };

const firstEvent = (order: Order, statuses: string[]) => {
  const events = (order.shipments || [])
    .flatMap((shipment) => shipment.events || [])
    .filter((event) => event.applied && statuses.includes(event.status))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return events[0]?.createdAt ?? null;
};

// The order's journey as a stepper with the time of each step (placed → paid → shipping, from pickup to the door →
// delivered; or the in-person handover). A cancelled order ends with its cancellation. The bar fills up to the current
// step when it appears, and the current step pulses (both off with reduced motion).
export default function OrderProgress({ order }: { order: Order }) {
  const t = useTranslations('purchases.progress'),
    locale = useLocale();
  const paidAt = order.prepayments?.find((row) => row.kind === 'receipt')?.createdAt ?? null;
  const depositOnly = order.paymentPlan === 'deposit' && order.paymentStatus !== 'PAID';
  // A cash-on-delivery order with nothing to pay upfront is paid at the door, after shipping: a "paid" step before
  // shipping would read as done (or as owed now) when the customer has nothing to pay yet. Its payment line below
  // the stepper says whether the money has been collected.
  const payStep: Step[] =
    !order.paymentPlan && !(order.prepaidVnd || 0) && !paidAt
      ? []
      : [{ key: depositOnly ? 'deposited' : 'paid', at: paidAt }];
  const steps: Step[] =
    order.fulfillmentMethod === 'DIRECT_MEETING'
      ? [
          { key: 'placed', at: order.createdAt },
          ...payStep,
          { key: 'appointment', at: order.meeting?.history.find((entry) => entry.action === 'confirmed')?.at ?? null },
          { key: 'handedOver', at: order.meeting?.handoverAt ?? null },
        ]
      : [
          { key: 'placed', at: order.createdAt },
          ...payStep,
          { key: 'shipping', at: firstEvent(order, ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED']) },
          { key: 'delivered', at: firstEvent(order, ['DELIVERED']) ?? order.deliveredAt ?? null },
        ];
  const cancelled = order.status === 'CANCELLED';
  const shown = cancelled
    ? [...steps.filter((step) => step.at), { key: 'cancelled', at: order.cancelledAt ?? order.updatedAt }]
    : steps;
  // The furthest step with a time: a step before it with no record (an order delivered without carrier events) was
  // still passed, so it shows as done rather than as a step still to come.
  const current = shown.reduce((last, step, index) => (step.at ? index : last), -1);
  const time = (iso: string) =>
    new Date(iso).toLocaleString(locale, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  return (
    <ol className={`order-progress${cancelled ? ' is-cancelled' : ''}`} aria-label={t('label')}>
      {shown.map((step, index) => (
        <li
          key={step.key}
          style={{ '--step': index } as React.CSSProperties}
          className={index === current ? 'is-current' : index < current ? 'is-done' : ''}
          aria-current={index === current ? 'step' : undefined}
        >
          <span className="order-progress-dot" aria-hidden="true">
            {index <= current ? (step.key === 'cancelled' ? '×' : '✓') : index + 1}
          </span>
          <strong>{t(step.key)}</strong>
          {step.at && <small>{time(step.at)}</small>}
        </li>
      ))}
    </ol>
  );
}
