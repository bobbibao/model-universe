'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { meetingOf, type Order } from '../order';

/** Where the goods go, or when the customer comes for them. */
export const OrderPlace = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('orders');
  const visit = useTranslations('visit');
  const { date, time } = useShopFormat();
  const meeting = meetingOf(order);
  const { recipientName, phone, address, ward, district, city, note, handoverCode } = order;
  const visitOf = (wish: { readonly date: string; readonly slot: string }): string =>
    t('visitAt', { date: date(wish.date), slot: visit(`slots.${wish.slot}`) });

  return (
    <div className="space-y-1.5 text-sm leading-6 text-ink">
      <p className="font-semibold">
        {recipientName} · <span className="tabular-nums">{phone}</span>
      </p>
      <p className="wrap-anywhere">{[address, ward, district, city].filter(Boolean).join(', ')}</p>
      {meeting ? (
        <>
          <p>
            {meeting.confirmedAt
              ? t('visitConfirmed', { time: time(meeting.confirmedAt) })
              : visitOf(meeting.changeRequest ?? meeting.requested)}
          </p>
          {/* The visit ends with its order. */}
          <p className="font-medium text-brand">
            {t(`meeting.${order.status === 'CANCELLED' ? 'CANCELLED' : meeting.status}`)}
          </p>
        </>
      ) : null}
      {handoverCode && order.status === 'PROCESSING' ? (
        <p className="rounded-control bg-paper p-3">
          {t('handoverCode')} <strong className="text-base font-semibold tracking-widest">{handoverCode}</strong>
          <span className="block text-muted">{t('handoverNote')}</span>
        </p>
      ) : null}
      {note ? <p className="wrap-anywhere text-muted">{t('note', { note })}</p> : null}
    </div>
  );
};
