'use client';

import type { paths } from '@mu/api-client';
import { Button, Checkbox } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { AmountList } from '@/features/checkout/components/amount-list';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import { EvidenceLinks } from '@/features/requests/components/evidence-links';
import {
  accountNumberOf,
  isAccountComplete,
  NO_ACCOUNT,
  PayoutAccountFields,
} from '@/features/requests/components/payout-account-fields';
import { ReasonActionIsland } from '@/features/requests/islands/reason-action.island';
import { useEvidence } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Pawn } from '../trade-in';

export type DisposalDecision =
  paths['/api/v1/pawn/{contractId}/disposal/decision']['post']['requestBody']['content']['application/json'];
type Statement = NonNullable<Pawn['disposalStatement']>;

export interface IPawnDisposalIslandProps {
  readonly request: Pawn;
  readonly statement: Statement;
  readonly onDecide: (decision: DisposalDecision, done: string) => Promise<void>;
}

const AcceptStatement = ({ request, statement, onDecide }: IPawnDisposalIslandProps) => {
  const t = useTranslations('tradeIn.disposal');
  const evidence = useEvidence('pawn_settlement');
  const { isSending, problem, setProblem, send } = useSending();
  const [isTermsAccepted, setIsTermsAccepted] = useState(false);
  const [isCostsAccepted, setIsCostsAccepted] = useState(false);
  const [isAccrualKnown, setIsAccrualKnown] = useState(false);
  const [account, setAccount] = useState(NO_ACCOUNT);
  const hasSurplus = statement.surplusVnd > 0;
  const isAgreed = isTermsAccepted && isCostsAccepted && isAccrualKnown && evidence.files.length > 0;

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (hasSurplus && !isAccountComplete(account)) {
      setProblem(t('accountIncomplete'));
      return;
    }
    const payoutAccount = {
      bankName: account.bankName.trim(),
      accountNumber: accountNumberOf(account),
      holderName: account.accountHolder.trim(),
    };
    await send(() =>
      onDecide(
        {
          decision: 'accept',
          expectedVersion: request.version,
          termsAccepted: true,
          costsAccepted: true,
          accrualAcknowledged: true,
          evidenceIds: evidence.ids,
          ...(hasSurplus ? { payoutAccount } : {}),
        },
        t('acceptedNow'),
      ),
    );
  };

  return (
    <form className="space-y-5 border-t border-ivory-line pt-5" noValidate onSubmit={(event) => void submit(event)}>
      <EvidenceField evidence={evidence} label={t('signedCopy')} hint={t('signedCopyHint')} isRequired />
      {hasSurplus ? <PayoutAccountFields account={account} onChange={setAccount} /> : null}
      <div className="space-y-2">
        <Checkbox
          checked={isTermsAccepted}
          onCheckedChange={(checked) => {
            setIsTermsAccepted(checked === true);
          }}
          label={t('termsAccepted')}
        />
        <Checkbox
          checked={isCostsAccepted}
          onCheckedChange={(checked) => {
            setIsCostsAccepted(checked === true);
          }}
          label={t('costsAccepted')}
        />
        <Checkbox
          checked={isAccrualKnown}
          onCheckedChange={(checked) => {
            setIsAccrualKnown(checked === true);
          }}
          label={t('accrualKnown')}
        />
      </div>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <Button type="submit" isLoading={isSending} disabled={!isAgreed || evidence.isUploading}>
        {t('accept')}
      </Button>
    </form>
  );
};

/** What the sale of a pawned unit brought, and where that money goes. Both sides sign it. */
export const PawnDisposalIsland = ({ request, statement, onDecide }: IPawnDisposalIslandProps) => {
  const t = useTranslations('tradeIn.disposal');
  const { money, time } = useShopFormat();
  const isOpen = request.disposalSettledAt === null;
  const costsVnd = statement.costs.reduce((sum, { amountVnd }) => sum + amountVnd, 0);

  return (
    <div className="space-y-5">
      <p className="text-sm leading-6 text-muted">{t('rule')}</p>
      <AmountList
        rows={[
          { key: 'proceeds', label: t('proceeds'), value: money(statement.netProceedsVnd) },
          { key: 'costs', label: t('costs'), value: money(costsVnd) },
          { key: 'principal', label: t('principal'), value: money(statement.principalAppliedVnd) },
          { key: 'interest', label: t('interest'), value: money(statement.interestAppliedVnd) },
          { key: 'left', label: t('left'), value: money(statement.remainingVnd) },
          { key: 'surplus', label: t('surplus'), value: money(statement.surplusVnd), tone: 'total' },
        ]}
      />
      <p className="text-sm text-muted">{t('asOf', { time: time(statement.asOf) })}</p>
      {statement.costs.length > 0 ? (
        <ul className="divide-y divide-ivory-line rounded-card border border-ivory-line text-sm">
          {statement.costs.map(({ description, amountVnd, evidenceId }) => (
            <li key={evidenceId} className="space-y-2 px-4 py-3">
              <p className="flex justify-between gap-4 text-ink">
                <span className="min-w-0 wrap-anywhere">{description}</span>
                <span className="shrink-0 font-medium tabular-nums">{money(amountVnd)}</span>
              </p>
              <EvidenceLinks files={[{ id: evidenceId, originalName: t('costFile') }]} />
            </li>
          ))}
        </ul>
      ) : null}
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">{t('agreement')}</summary>
        <p className="leading-6 wrap-anywhere whitespace-pre-line text-ink">{statement.agreementText}</p>
      </details>
      {statement.status === 'accepted' ? <Notice tone="success">{t('accepted')}</Notice> : null}
      {isOpen && statement.status === 'offered' ? (
        <AcceptStatement request={request} statement={statement} onDecide={onDecide} />
      ) : null}
      {isOpen ? (
        <div className="-ml-4">
          <ReasonActionIsland
            label={t('withdraw')}
            title={t('withdraw')}
            description={t('withdrawNote')}
            reasonLabel={t('withdrawReason')}
            isDanger
            onSend={(details) =>
              onDecide({ decision: 'withdraw', expectedVersion: request.version, details }, t('withdrawn'))
            }
          />
        </div>
      ) : null}
    </div>
  );
};
