'use client';

import type { paths } from '@mu/api-client';
import { BANKS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import { NoteForm } from '../components/note-form';
import { PawnLedger } from '../components/pawn-ledger';
import { type DisposalStatement, PayoutAccount, SignedCopies, StatementAmounts } from '../components/pawn-statement';
import type { Pawn } from '../trade-in';
import { usePhotoInput } from '../use-photo-input';

export type DisposalDecision =
  paths['/api/v1/pawn/{contractId}/disposal/decision']['post']['requestBody']['content']['application/json'];

const ACCOUNT_FIELDS = [
  { name: 'bankName', maxLength: 255 },
  { name: 'accountNumber', maxLength: 128 },
  { name: 'holderName', maxLength: 255 },
] as const;
const AMOUNTS = [
  ...(['proceedsVnd', 'costsVnd', 'principalAppliedVnd', 'interestAppliedVnd'] as const),
  ...(['remainingVnd', 'surplusVnd', 'surplusPaidVnd'] as const),
] as const;

interface IDecisionProps {
  readonly contract: Pawn;
  readonly isBusy: boolean;
  readonly onDecide: (decision: DisposalDecision) => void;
}

const AccountFields = ({ listId }: { readonly listId: string }) => {
  const t = useTranslations('pawnDisposal');
  return (
    <>
      {ACCOUNT_FIELDS.map(({ name, maxLength }) => (
        <label key={name} className="mu-field">
          {t(name)}
          <input
            name={name}
            maxLength={maxLength}
            required
            autoComplete="off"
            inputMode={name === 'accountNumber' ? 'numeric' : undefined}
            list={name === 'bankName' ? listId : undefined}
          />
        </label>
      ))}
      <datalist id={listId}>
        {BANKS.map(({ bin, label }) => (
          <option key={bin} value={label} />
        ))}
      </datalist>
    </>
  );
};

const AcceptStatement = ({
  contract,
  statement,
  isBusy,
  onDecide,
}: IDecisionProps & { readonly statement: DisposalStatement }) => {
  const t = useTranslations('pawnDisposal');
  const tForm = useTranslations('serviceForm');
  const { files, isUploading, isFull, onChange } = usePhotoInput('pawn_settlement');
  const hasSurplus = statement.surplusVnd > 0;

  // Every box and field is required, so the form comes here only when it is complete.
  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string): string => {
      const value = form.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    const payoutAccount = {
      bankName: text('bankName'),
      // The bank takes only letters and digits.
      accountNumber: text('accountNumber').replaceAll(/[\s.-]/g, ''),
      holderName: text('holderName'),
    };
    onDecide({
      decision: 'accept',
      expectedVersion: contract.version,
      termsAccepted: true,
      costsAccepted: true,
      ...(form.has('accrualAcknowledged') ? { accrualAcknowledged: true } : {}),
      evidenceIds: files.map(({ id }) => id),
      ...(hasSurplus ? { payoutAccount } : {}),
    });
  };

  return (
    <form aria-label={t('accept')} className="space-y-4" onSubmit={submit}>
      <label className="mu-field">
        {t('signedAmendment')}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={isBusy || isUploading || isFull}
          onChange={onChange}
        />
      </label>
      {files.map(({ id, name }) => (
        <p className="mu-note break-all" key={id}>
          {name}
        </p>
      ))}
      {hasSurplus && <AccountFields listId={`pawn-bank-names-${String(contract.id)}`} />}
      {contract.terms?.policy.calculation === 'compound_0_3_v2' && (
        <label className="flex items-start gap-3 text-sm">
          <input name="accrualAcknowledged" type="checkbox" required />
          {tForm('disposalAccrual')}
        </label>
      )}
      <label className="flex items-start gap-3 text-sm">
        <input name="termsAccepted" type="checkbox" required />
        {t('termsAccepted')}
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input name="costsAccepted" type="checkbox" required />
        {t('costsAccepted')}
      </label>
      <button type="submit" className="mu-button" disabled={isBusy || isUploading || files.length === 0}>
        {t('accept')}
      </button>
    </form>
  );
};

/** The amendment both sides sign: what the sale brought, and where that money goes. */
const Statement = ({
  statement,
  ...decision
}: IDecisionProps & {
  readonly statement: DisposalStatement;
}) => {
  const t = useTranslations('pawnDisposal');
  const { money } = useShopFormat();
  const { dateTime } = useShownTime();
  const { contract, isBusy, onDecide } = decision;
  const { agreementText, asOf, netProceedsVnd, orderId, payoutAccount, signatureEvidenceIds, status } = statement;
  return (
    <div className="space-y-4 rounded border border-slate-200 p-4">
      <h4 className="font-bold">{t(status)}</h4>
      <p>{t('saleOption', { id: orderId, amount: money(netProceedsVnd) })}</p>
      <p className="mu-note">{t('asOf', { date: dateTime(asOf) })}</p>
      <p className="whitespace-pre-line break-words">{agreementText}</p>
      <StatementAmounts statement={statement} />
      <PayoutAccount account={payoutAccount} className="mu-note break-words" />
      <SignedCopies ids={signatureEvidenceIds} />
      {status === 'offered' && <AcceptStatement statement={statement} {...decision} />}
      <NoteForm
        className="space-y-4"
        formLabel={t('withdraw')}
        label={t('withdrawReason')}
        submitLabel={t('withdraw')}
        buttonClassName="mu-button"
        isBusy={isBusy}
        onSend={(details) => {
          onDecide({ decision: 'withdraw', expectedVersion: contract.version, details });
        }}
      />
    </div>
  );
};

export interface IPawnDisposalIslandProps {
  readonly contract: Pawn;
  readonly disposal: NonNullable<Pawn['disposal']>;
  readonly isBusy: boolean;
  /** `false`: the shop refused it. */
  readonly onDecide: (decision: DisposalDecision) => Promise<boolean>;
}

/** After the shop sold a pawned unit: where the money of the sale went, or should go. */
export const PawnDisposalIsland = ({ contract, disposal, isBusy, onDecide }: IPawnDisposalIslandProps) => {
  const t = useTranslations('pawnDisposal');
  const { money } = useShopFormat();
  const { dateTime } = useShownTime();
  const [hasFailed, setHasFailed] = useState(false);
  const { disposalSettledAt, disposalStatement } = contract;
  const decide = async (decision: DisposalDecision): Promise<void> => {
    setHasFailed(false);
    setHasFailed(!(await onDecide(decision)));
  };
  return (
    <section className="space-y-5 border-t border-slate-200 pt-6" aria-label={t('title')}>
      <h3 className="text-xl font-bold">{t('title')}</h3>
      <p className="mu-note">{t('rule')}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        {AMOUNTS.map((key) => (
          <div key={key}>
            <dt className="mu-note">{t(key)}</dt>
            <dd className="font-semibold">{money(disposal[key])}</dd>
          </div>
        ))}
      </dl>
      {disposalSettledAt === null ? null : (
        <p className="mu-note">{t('interestStopped', { date: dateTime(disposalSettledAt) })}</p>
      )}
      {disposal.reconciliationRequired && (
        <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-4 text-amber-950">
          {t('reconciliationRequired')}
        </p>
      )}
      {hasFailed && (
        <p role="alert" className="text-red-700">
          {t('failed')}
        </p>
      )}
      {disposalStatement && (
        <Statement
          statement={disposalStatement}
          contract={contract}
          isBusy={isBusy}
          onDecide={(decision) => void decide(decision)}
        />
      )}
      <PawnLedger entries={disposal.entries} />
    </section>
  );
};
