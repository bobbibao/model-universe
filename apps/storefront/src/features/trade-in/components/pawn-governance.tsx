'use client';

import { useTranslations } from 'next-intl';
import { RefundHistory } from '@/features/requests/components/refund-history';
import { RefundFormIsland } from '@/features/requests/islands/refund-form.island';
import { type IRefundRequest, refundableVnd } from '@/features/requests/refund';
import { useShopFormat } from '@/lib/use-shop-format';
import { isPawnRunning, NOTE_MAX, type Pawn } from '../trade-in';
import { NoteForm } from './note-form';

interface IContractProps {
  readonly contract: Pawn;
}

/** Whether the shop can lend at all yet, and by which rule. */
const TermsState = ({ contract: { disbursedAt, governance, terms } }: IContractProps) => {
  const t = useTranslations('pawn.governance');
  const isApproved = terms?.policy.legalMode === 'approved';
  const title = isApproved || disbursedAt ? 'termsTitle' : 'notDisbursable';
  const rule = terms?.policy.calculation === 'compound_0_3_v2' ? 'compound' : 'asAccepted';
  return (
    <div
      role="status"
      className={`rounded-xl border p-4 text-sm ${
        isApproved
          ? 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
          : 'border-amber-200 bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100'
      }`}
    >
      <strong>{t(terms ? title : 'awaitingTerms')}</strong>
      <p className="mt-1">
        {terms ? t(terms.policy.dailyRateBasisPoints === 0 ? 'zeroRate' : rule) : t('awaitingTermsBody')}
      </p>
      {governance.disputed && <p className="mt-2 font-bold text-red-700">{t('disputed')}</p>}
    </div>
  );
};

/** What is left of the loan while it runs, and what the customer paid ahead. */
const Left = ({ contract }: IContractProps) => {
  const t = useTranslations('pawn.governance');
  const { money } = useShopFormat();
  const { balance, paidAt, terms } = contract;
  const { availableCreditVnd = 0, surplusCreditVnd = 0 } = balance;
  const rows = [
    ...(isPawnRunning(contract)
      ? [
          { label: t('principalLeft'), amountVnd: balance.principalOutstandingVnd ?? terms?.principalVnd ?? 0 },
          { label: t('interestLeft'), amountVnd: balance.interestOutstandingVnd ?? balance.interestVnd },
        ]
      : []),
    ...(availableCreditVnd > 0 ? [{ label: t('customerCreditLeft'), amountVnd: availableCreditVnd }] : []),
    ...(surplusCreditVnd > 0 && paidAt !== null ? [{ label: t('customerSurplus'), amountVnd: surplusCreditVnd }] : []),
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-4 text-sm">
      {rows.map(({ label, amountVnd }) => (
        <div key={label}>
          <dt className="mu-note">{label}</dt>
          <dd className="mt-1 font-bold">{money(amountVnd)}</dd>
        </div>
      ))}
    </dl>
  );
};

interface IExtensionProps {
  readonly contractId: number;
  readonly extension: NonNullable<Pawn['extensionRequest']>;
  readonly account: NonNullable<Pawn['redeemTransfer']>['account'];
}

/** More time that the customer asked for: the interest of it is paid ahead. */
const Extension = ({ contractId, extension, account }: IExtensionProps) => {
  const t = useTranslations('pawn.governance');
  const { money } = useShopFormat();
  const { ceilingVnd = 0, creditDueVnd = 0, creditReceivedVnd, projectedDebtVnd = 0 } = extension;
  const isPaid = creditReceivedVnd >= creditDueVnd;
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-4 text-sm">
      <h3 className="font-bold">{t('extensionTitle')}</h3>
      <p>
        {t('customerCreditDue')} <b>{money(creditDueVnd)}</b>
      </p>
      {isPaid && creditDueVnd > 0 && <p>{t('creditReceived', { amount: money(creditReceivedVnd) })}</p>}
      {!isPaid && (
        <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
          <p>{t('customerPay', { amount: money(creditDueVnd), memo: `CC${String(contractId)} GIA HAN` })}</p>
          <p className="mt-1">
            {account
              ? `${account.bankName} · ${account.accountNumber} · ${account.accountHolder}`
              : t('customerAccountPending')}
          </p>
        </div>
      )}
      <p>
        {t('projected')} <b>{money(projectedDebtVnd)}</b> / {t('ceiling')} <b>{money(ceilingVnd)}</b>
      </p>
    </div>
  );
};

/** Money of the customer that is left at the shop after they redeemed the unit. */
const surplusOf = ({ balance, paidAt, refunds }: Pawn): number =>
  paidAt === null ? 0 : refundableVnd(balance.surplusCreditVnd ?? 0, refunds);

export interface IPawnGovernanceProps extends IContractProps {
  readonly isBusy: boolean;
  readonly onRefund: (request: IRefundRequest, requestKey: string) => Promise<void>;
  readonly onDispute: (details: string) => void;
}

/** The state of the agreement, what is left of the loan, and a way to have the shop check something. */
export const PawnGovernance = ({ contract, isBusy, onRefund, onDispute }: IPawnGovernanceProps) => {
  const t = useTranslations('pawn.governance');
  const { id, disbursedAt, extensionRequest, redeemTransfer, refunds } = contract;
  return (
    <div className="space-y-4">
      <TermsState contract={contract} />
      {disbursedAt && <Left contract={contract} />}
      {extensionRequest && (
        <Extension contractId={id} extension={extensionRequest} account={redeemTransfer?.account ?? null} />
      )}
      <RefundHistory refunds={refunds} />
      <RefundFormIsland key={`credit-${String(id)}`} maxVnd={surplusOf(contract)} onSend={onRefund} />
      <details className="rounded-xl border border-slate-200 p-4">
        <summary className="cursor-pointer font-semibold">{t('supportTitle')}</summary>
        <NoteForm
          key={contract.version}
          className="mt-3 space-y-3"
          label={t('supportDetails')}
          submitLabel={t('supportSubmit')}
          buttonClassName="mu-button"
          maxLength={NOTE_MAX}
          isBusy={isBusy}
          onSend={onDispute}
        />
      </details>
    </div>
  );
};
