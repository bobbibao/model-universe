'use client';

import { useLocale, useTranslations } from 'next-intl';
import { deliveryDayRange } from '@/shared/fulfillment';
import type { Order } from '@/shared/types/order';

const DAY_MS = 86_400_000;

// "Giao dự kiến  T7, 14/12 – CN, 15/12  (1–2 ngày)": the carrier's estimate as calendar dates (Vietnam time) counted
// from `from` (now in the cart; the pickup for a parcel already on its way). Nothing when the estimate is unknown.
export default function DeliveryEta({
  estimate,
  from,
  className = '',
}: {
  estimate: string | null | undefined;
  from?: string | Date | null;
  className?: string;
}) {
  const t = useTranslations('fulfillment');
  const locale = useLocale();
  const range = deliveryDayRange(estimate);
  if (!range) return null;
  const start = from ? new Date(from).getTime() : Date.now();
  // A start so old that the window has passed (a late parcel) counts from today instead.
  const base = start + range.max * DAY_MS < Date.now() ? Date.now() : start;
  const format = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const first = format.format(new Date(base + range.min * DAY_MS));
  const last = format.format(new Date(base + range.max * DAY_MS));
  return (
    <p className={`delivery-eta ${className}`.trim()}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </svg>
      <span>{t('etaLabel')}</span>
      <strong>{first === last ? first : `${first} – ${last}`}</strong>
      <small>
        {range.min === range.max ? t('etaDay', { days: range.min }) : t('etaDays', { min: range.min, max: range.max })}
      </small>
    </p>
  );
}

const MOVING = ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'];

// What an order's expected delivery counts from: the courier's pickup once the parcel is moving, otherwise today.
// Null when there is nothing to expect (collected at the shop, delivered, cancelled, no carrier estimate).
export const orderEta = (order: Order): { estimate: string; from: string | null } | null => {
  const estimate = order.shippingQuote?.carrier?.estimatedDelivery;
  if (!estimate || order.fulfillmentMethod === 'DIRECT_MEETING' || ['DELIVERED', 'CANCELLED'].includes(order.status))
    return null;
  const shipment = order.shipments?.filter((row) => row.status !== 'CANCELLED').at(-1);
  if (shipment && !MOVING.includes(shipment.status) && !['CREATED', 'AWAITING_PICKUP'].includes(shipment.status))
    return null;
  const pickup = shipment?.events?.find((event) => event.applied && MOVING.includes(event.status));
  return { estimate, from: pickup?.createdAt ?? null };
};
