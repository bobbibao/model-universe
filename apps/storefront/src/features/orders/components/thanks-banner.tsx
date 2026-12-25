'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { DeliveryEta } from '@/components/delivery-eta';
import { useCopy } from '@/lib/use-copy';
import { meetingOf, type Order, orderCode, visitDay } from '../utils/order';
import { OrderStatusBadge } from './order-status-badge';

const Fact = ({ label, children }: { readonly label: string; readonly children: ReactNode }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

const useNextStep = (order: Order) => {
  const t = useTranslations('checkout.thanks');
  const tFulfillment = useTranslations('fulfillment');
  if (order.fulfillmentMethod !== 'DIRECT_MEETING')
    return { text: t(order.prepaidVnd > 0 ? 'nextCourier' : 'nextCourierUnpaid'), visit: null };
  const visit = meetingOf(order)?.requested;
  const date = visit ? visitDay(visit.date) : '';
  const slot = visit ? tFulfillment(`slots.${visit.slot}`) : '';
  return { text: t('nextInPerson', { date, slot }), visit: `${date} · ${slot}` };
};

export interface IThanksBannerProps {
  readonly order: Order;
  readonly firstName: string;
}

/** That the order is placed, for whom, and what people look for first: its code, when it comes and where it is. */
export const ThanksBanner = ({ order, firstName }: IThanksBannerProps) => {
  const t = useTranslations('checkout.thanks');
  const tCommon = useTranslations('common');
  const copy = useCopy();
  const { text, visit } = useNextStep(order);
  const estimate = order.delivery?.estimatedDelivery;
  const code = orderCode(order.id);
  return (
    <header className="thanks-banner">
      <div className="thanks-banner-main">
        <span className="thanks-check" aria-hidden="true">
          <svg viewBox="0 0 32 32">
            <path d="M8 16.5l5.5 5.5L24 11" />
          </svg>
        </span>
        <div>
          <small>{t('placed')}</small>
          <h1>{t('greeting', { name: firstName })}</h1>
          <p>{text}</p>
        </div>
      </div>
      <dl className="thanks-facts">
        <Fact label={t('orderCode')}>
          <strong>{code}</strong>
          <button
            type="button"
            onClick={() => {
              copy(code, t('copied'), tCommon('copyFailed'));
            }}
          >
            {t('copy')}
          </button>
        </Fact>
        <Fact label={t(order.fulfillmentMethod === 'DIRECT_MEETING' ? 'visit' : 'eta')}>
          {visit === null && estimate ? (
            <DeliveryEta estimate={estimate} className="is-inline" />
          ) : (
            <strong>{visit ?? '—'}</strong>
          )}
        </Fact>
        <Fact label={t('status')}>
          <OrderStatusBadge order={order} />
        </Fact>
      </dl>
    </header>
  );
};
