'use client';

import { StatusBadge } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import type { CustomerRefund } from '../refund';

/** Money the customer asked back, and how far it got. */
export const RefundList = ({ refunds }: { readonly refunds: readonly CustomerRefund[] }) => {
  const t = useTranslations('requests');
  const { money, time } = useShopFormat();

  if (refunds.length === 0) return null;
  return (
    <ul aria-label={t('refunds')} className="divide-y divide-ivory-line rounded-card border border-ivory-line">
      {refunds.map(({ id, amountVnd, status, createdAt }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
          <div>
            <p className="font-semibold text-ink tabular-nums">{t('refundOf', { amount: money(amountVnd) })}</p>
            <p className="text-muted">{t('refundSentAt', { id, time: time(createdAt) })}</p>
          </div>
          <StatusBadge status={status} label={t(`refundStatuses.${status}`)} />
        </li>
      ))}
    </ul>
  );
};
