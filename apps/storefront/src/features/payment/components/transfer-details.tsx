'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { PaymentRow } from './payment-row';

export interface ITransferDetailsProps {
  readonly transfer: {
    readonly amountVnd: number;
    readonly memo: string;
    /** `null` while the shop has not said where its money goes. */
    readonly account: {
      readonly bankName: string;
      readonly accountNumber: string;
      readonly accountHolder: string;
    } | null;
  };
}

/** A transfer the customer makes by hand; staff compare it with the bank. */
export const TransferDetails = ({ transfer: { amountVnd, memo, account } }: ITransferDetailsProps) => {
  const t = useTranslations('payment');
  const { money } = useShopFormat();

  return (
    <div className="rounded-card border border-ivory-line p-4">
      <dl className="divide-y divide-ivory-line">
        <PaymentRow label={t('amount')} value={money(amountVnd)} copied={String(amountVnd)} />
        <PaymentRow label={t('memo')} value={memo} copied={memo} />
        {account ? (
          <>
            <PaymentRow label={t('bank')} value={account.bankName} />
            <PaymentRow label={t('accountNumber')} value={account.accountNumber} copied={account.accountNumber} />
            <PaymentRow label={t('accountName')} value={account.accountHolder} />
          </>
        ) : null}
      </dl>
      {account ? null : <p className="mt-2 text-sm leading-6 text-ink">{t('accountPending')}</p>}
    </div>
  );
};
