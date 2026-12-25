'use client';

import { SHOP_TIME_ZONE } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';

const DAY_MS = 86_400_000;

/** A carrier says "2 – 2.6 ngày": whole days, at least one. `null` when it names none. */
const deliveryDays = (estimate: string | null | undefined): { readonly min: number; readonly max: number } | null => {
  const numbers = (estimate ?? '').match(/\d+(?:[.,]\d+)?/g)?.map((text) => Number(text.replace(',', '.'))) ?? [];
  if (numbers.length === 0) return null;
  const min = Math.max(1, Math.ceil(Math.min(...numbers)));
  return { min, max: Math.max(min, Math.ceil(Math.max(...numbers))) };
};

export interface IDeliveryEtaProps {
  readonly estimate: string | null | undefined;
  /** When the carrier took the parcel; without it the days count from now. */
  readonly from?: string | null;
  readonly className?: string;
}

/** The estimate of the carrier as days of the calendar: `Giao dự kiến T7, 14/12 – CN, 15/12`. */
export const DeliveryEta = ({ estimate, from = null, className = '' }: IDeliveryEtaProps) => {
  const t = useTranslations('fulfillment');
  const locale = useLocale();
  const days = deliveryDays(estimate);
  if (!days) return null;
  const start = from === null ? Date.now() : Date.parse(from);
  // The days of a late parcel are over, so they count from today.
  const base = start + days.max * DAY_MS < Date.now() ? Date.now() : start;
  const format = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'vi-VN', {
    ...{ weekday: 'short', day: '2-digit', month: '2-digit' },
    timeZone: SHOP_TIME_ZONE,
  });
  const first = format.format(base + days.min * DAY_MS);
  const last = format.format(base + days.max * DAY_MS);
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
      <small>{days.min === days.max ? t('etaDay', { days: days.min }) : t('etaDays', { ...days })}</small>
    </p>
  );
};
