'use client';

import { Timeline } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Hold } from '../hold';

/** Only their own words: what staff and the system wrote down is for the shop. */
const OWN_WORDS: ReadonlySet<string> = new Set(['customer_dispute', 'cancel_requested']);

const PAYMENT_WORD: Readonly<
  Record<Hold['payments'][number]['kind'], 'received' | 'refunded' | 'forfeited' | 'other'>
> = {
  receipt: 'received',
  unallocated_receipt: 'received',
  refund: 'refunded',
  forfeit: 'forfeited',
  reversal: 'other',
  refund_request: 'other',
  refund_approved: 'other',
};

/** The money and the steps of a hold. */
export const HoldHistory = ({ hold: { payments, events } }: { readonly hold: Hold }) => {
  const t = useTranslations('holds');
  const { money, time } = useShopFormat();

  return (
    <div className="space-y-5">
      {payments.length > 0 ? (
        <ul className="divide-y divide-ivory-line rounded-card border border-ivory-line">
          {payments.map(({ id, kind, amountVnd, externalReference, createdAt }) => (
            <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-ink">{t(`payments.${PAYMENT_WORD[kind]}`)}</p>
                <p className="wrap-anywhere text-muted">
                  {time(createdAt)} · {externalReference}
                </p>
              </div>
              <p className="font-semibold text-ink tabular-nums">{money(amountVnd)}</p>
            </li>
          ))}
        </ul>
      ) : null}
      <Timeline
        aria-label={t('history')}
        size="sm"
        items={events.map(({ id, action, reason, createdAt }) => ({
          id: String(id),
          title: t.has(`events.${action}`) ? t(`events.${action}`) : t('events.other'),
          description: OWN_WORDS.has(action) ? (reason ?? undefined) : undefined,
          timestamp: time(createdAt),
          status: 'completed',
        }))}
      />
    </div>
  );
};
