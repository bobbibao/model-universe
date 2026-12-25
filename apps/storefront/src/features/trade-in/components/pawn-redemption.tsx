'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import type { Pawn } from '../utils/trade-in';

export interface IPawnRedemptionProps {
  readonly contract: Pawn;
  readonly isBusy: boolean;
  readonly onRefresh: () => void;
}

/** What it takes to get the unit back now, and how to pay it. */
export const PawnRedemption = ({ contract, isBusy, onRefresh }: IPawnRedemptionProps) => {
  const t = useTranslations('pawn');
  const { money } = useShopFormat();
  const { short } = useShownTime();
  const { balance, dueAt, isOverdue, redeemTransfer } = contract;
  return (
    <div className="rounded-lg bg-cyan-50 p-4">
      <h3 className="font-bold">{t('redemptionEstimate')}</h3>
      <p className="mt-3 text-3xl font-bold">{money(balance.remainingVnd)}</p>
      <p className="mu-note">
        {t('interest')}: {money(balance.interestVnd)} · {t('chargedDays', { days: balance.days })}
      </p>
      <p className="mu-note">
        {t('collected')}: {money(balance.collectedVnd)}
      </p>
      <p className="mu-note">{t('asOf', { date: short(balance.asOf) })}</p>
      <p className="mu-note">
        {t('dueAt')}: {dueAt ? short(dueAt) : '—'}
      </p>
      {isOverdue && <p className="mt-2 font-semibold text-red-700">{t('overdueCustomer')}</p>}
      {redeemTransfer && (
        <div className="mt-3 rounded-lg border border-cyan-200 bg-white p-3 text-sm">
          <p className="font-semibold">{t('redeemTransfer')}</p>
          <p>
            {t('redeemTransferMemo')}: <b>{redeemTransfer.memo}</b>
          </p>
          {redeemTransfer.account ? (
            <p>
              {redeemTransfer.account.bankName} · {redeemTransfer.account.accountNumber} ·{' '}
              {redeemTransfer.account.accountHolder}
            </p>
          ) : (
            <p className="mu-note">{t('redeemAccountPending')}</p>
          )}
          <p className="mu-note">{t('redeemTransferNote')}</p>
        </div>
      )}
      <button type="button" className="mt-3 underline" disabled={isBusy} onClick={onRefresh}>
        {t('refreshEstimate')}
      </button>
    </div>
  );
};
