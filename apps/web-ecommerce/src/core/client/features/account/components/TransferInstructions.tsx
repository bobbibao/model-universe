'use client';

import { useLocale, useTranslations } from 'next-intl';
import { formatVND } from '@/shared/server/utils/utils';
import type { Order } from '@/shared/types/order';
import { copyText } from '@/shared/client/utils/copyText';

// What the customer transfers while an order's deposit or full payment is outstanding. The shop verifies the actual
// incoming transfer before shipping; a screenshot alone is not a payment.
export default function TransferInstructions({ order }: { order: Order }) {
  const t = useTranslations('checkout.payment'),
    locale = useLocale();
  const info = order.transferInstructions;
  if (!info) return null;
  const copy = (label: string, value: string) =>
    void copyText(value, { done: t('copied', { label }), failed: t('copyFailed', { label }) });
  // `copyValue` is what goes to the clipboard when it differs from what is shown: the amount is copied as plain
  // digits, so it pastes into a banking app's amount field.
  const row = (label: string, value: string, copyValue?: string) => (
    <div>
      <dt>{label}</dt>
      <dd>
        <span>{value}</span>
        {copyValue !== undefined && (
          <button type="button" onClick={() => copy(label, copyValue)} aria-label={t('copy', { label })}>
            {t('copyShort')}
          </button>
        )}
      </dd>
    </div>
  );
  return (
    <section className="transfer-instructions" aria-labelledby={`transfer-${order.id}`}>
      <h3 id={`transfer-${order.id}`}>{order.paymentPlan === 'full' ? t('awaitingFull') : t('awaitingDeposit')}</h3>
      <dl>
        {row(t('amount'), formatVND(info.amountVnd, locale), String(info.amountVnd))}
        {row(t('memo'), info.memo, info.memo)}
        {info.account && (
          <>
            {row(t('bank'), info.account.bankName)}
            {row(t('accountNumber'), info.account.accountNumber, info.account.accountNumber)}
            {row(t('accountHolder'), info.account.accountHolder)}
          </>
        )}
      </dl>
      <p>{info.account ? t('verifyNote') : t('accountPending')}</p>
    </section>
  );
}
