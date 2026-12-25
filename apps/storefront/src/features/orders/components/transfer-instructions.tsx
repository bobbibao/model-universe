'use client';

import { useTranslations } from 'next-intl';
import { useCopy } from '@/lib/use-copy';
import { useShopFormat } from '@/lib/use-shop-format';
import { type Order, orderCode, type OrderPayment } from '../utils/order';

interface IRowProps {
  readonly label: string;
  readonly value: string;
  /** What goes to the clipboard; without it the row cannot be copied. */
  readonly copied?: string;
}

const Row = ({ label, value, copied }: IRowProps) => {
  const t = useTranslations('checkout.payment');
  const copy = useCopy();
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <span>{value}</span>
        {copied !== undefined && (
          <button
            type="button"
            onClick={() => {
              copy(copied, t('copied', { label }), t('copyFailed', { label }));
            }}
            aria-label={t('copy', { label })}
          >
            {t('copyShort')}
          </button>
        )}
      </dd>
    </div>
  );
};

export interface ITransferInstructionsProps {
  readonly order: Pick<Order, 'id' | 'paymentPlan'>;
  readonly payment: OrderPayment;
}

/** What the customer transfers by hand while online payment is off. */
export const TransferInstructions = ({ order: { id, paymentPlan }, payment }: ITransferInstructionsProps) => {
  const t = useTranslations('checkout.payment');
  const { money } = useShopFormat();
  const { upfrontDueVnd, prepaidVnd, receivingAccount: account } = payment;
  const amountVnd = upfrontDueVnd - prepaidVnd;
  const memo = orderCode(id);
  const titleId = `transfer-${String(id)}`;
  return (
    <section className="transfer-instructions" aria-labelledby={titleId}>
      <h3 id={titleId}>{t(paymentPlan === 'full' ? 'awaitingFull' : 'awaitingDeposit')}</h3>
      <dl>
        <Row label={t('amount')} value={money(amountVnd)} copied={String(amountVnd)} />
        <Row label={t('memo')} value={memo} copied={memo} />
        {account && (
          <>
            <Row label={t('bank')} value={account.bankName} />
            <Row label={t('accountNumber')} value={account.accountNumber} copied={account.accountNumber} />
            <Row label={t('accountHolder')} value={account.accountHolder} />
          </>
        )}
      </dl>
      <p>{t(account ? 'verifyNote' : 'accountPending')}</p>
    </section>
  );
};
