'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import type { CustomerRefund } from '../refund';

/** Money the customer asked back, and how far it got. */
export const RefundHistory = ({ refunds }: { readonly refunds: readonly CustomerRefund[] }) => {
  const t = useTranslations('refundRequest');
  const { money } = useShopFormat();
  const { short } = useShownTime();
  return (
    <ul className="space-y-3">
      {refunds.map(({ id, amountVnd, status, createdAt }) => (
        <li key={id} className="rounded-lg border border-slate-200 p-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{t('amount', { amount: money(amountVnd) })}</strong>
            <span>{t(`status.${status}`)}</span>
          </div>
          <p className="mu-note">{t('requestSent', { id, time: short(createdAt) })}</p>
        </li>
      ))}
    </ul>
  );
};
