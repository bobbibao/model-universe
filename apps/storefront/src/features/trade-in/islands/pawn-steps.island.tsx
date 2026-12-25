'use client';

import type { paths } from '@mu/api-client';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { DateTimeInput } from '@/components/date-time-input/date-time-input';
import { parseDateValue } from '@/components/date-time-input/date-values';
import { NoteForm } from '../components/note-form';
import { canCancelPawn, type Pawn } from '../trade-in';
import { usePhotoInput } from '../use-photo-input';

export type PawnStep = paths['/api/v1/pawn/{contractId}/actions']['post']['requestBody']['content']['application/json'];

const DETAILS_MAX = 1500;

export interface IPawnStepsIslandProps {
  readonly contract: Pawn;
  readonly isBusy: boolean;
  readonly take: (body: PawnStep) => void;
}

const AcceptTerms = ({ contract: { terms, version }, isBusy, take }: IPawnStepsIslandProps) => {
  const t = useTranslations('pawn');
  const isDisposalAsked = terms?.disposalAfterGrace ?? false;
  // The boxes are required, so the form comes here only with all of them ticked.
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    take({
      action: 'accept',
      expectedVersion: version,
      termsAccepted: true,
      disposalTermsAccepted: isDisposalAsked,
    });
  };
  return (
    <form aria-label={t('accept')} className="space-y-4" onSubmit={submit}>
      <label className="flex items-start gap-3 text-sm">
        <input name="termsAccepted" type="checkbox" required />
        {t('termsAccepted')}
      </label>
      {isDisposalAsked && (
        <label className="flex items-start gap-3 text-sm">
          <input name="disposalTermsAccepted" type="checkbox" required />
          {t('disposalTermsAccepted')}
        </label>
      )}
      <button type="submit" className="mu-button" disabled={isBusy}>
        {t('accept')}
      </button>
    </form>
  );
};

const SignedContract = ({ contract: { version }, isBusy, take }: IPawnStepsIslandProps) => {
  const t = useTranslations('pawn');
  const { files, isUploading, isFull, onChange } = usePhotoInput('pawn');
  const isWaiting = isBusy || isUploading;
  return (
    <div className="space-y-4">
      <h3 className="font-bold">{t('signedContract')}</h3>
      <p className="mu-note">{t('signedContractNote')}</p>
      <label className="mu-field">
        {t('uploadContract')}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={isWaiting || isFull}
          onChange={onChange}
        />
      </label>
      {files.map(({ id, name }) => (
        <p className="mu-note" key={id}>
          {name}
        </p>
      ))}
      <button
        type="button"
        className="mu-button"
        disabled={isWaiting || files.length === 0}
        onClick={() => {
          take({ action: 'attach_contract', expectedVersion: version, evidenceIds: files.map(({ id }) => id) });
        }}
      >
        {t('attachContract')}
      </button>
    </div>
  );
};

const AskExtension = ({ contract: { version }, isBusy, take }: IPawnStepsIslandProps) => {
  const t = useTranslations('pawn');
  const [proposed, setProposed] = useState('');
  const [details, setDetails] = useState('');
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const proposedDueAt = parseDateValue(proposed)?.toISOString();
    if (proposedDueAt === undefined || details.trim() === '') return;
    take({ action: 'request_extension', expectedVersion: version, proposedDueAt, details: details.trim() });
  };
  return (
    <form aria-label={t('requestExtension')} className="space-y-4" onSubmit={submit}>
      <h3 className="font-bold">{t('requestExtension')}</h3>
      <label className="mu-field">
        {t('proposedDueAt')}
        <DateTimeInput name="proposedDueAt" hasTime required value={proposed} onValue={setProposed} />
      </label>
      <label className="mu-field">
        {t('customerDetails')}
        <textarea
          name="details"
          maxLength={DETAILS_MAX}
          required
          value={details}
          onChange={(event) => {
            setDetails(event.target.value);
          }}
        />
      </label>
      <p className="mu-note">{t('extensionNote')}</p>
      <button type="submit" className="mu-button" disabled={isBusy}>
        {t('requestExtension')}
      </button>
    </form>
  );
};

/** What the customer can do about a contract in its state. */
export const PawnStepsIsland = (props: IPawnStepsIslandProps) => {
  const t = useTranslations('pawn');
  const { contract, isBusy, take } = props;
  const { status, contractEvidenceIds, extensionRequest, terms, version } = contract;
  const isExtendable = (status === 'active' || status === 'DUE_GRACE') && !extensionRequest;
  return (
    <>
      {status === 'quoted' && <AcceptTerms {...props} />}
      {status === 'accepted' &&
        (contractEvidenceIds.length > 0 ? (
          <p className="mu-note">{t('contractUnderReview')}</p>
        ) : (
          <SignedContract {...props} />
        ))}
      {isExtendable &&
        (terms?.policy.calculation === 'compound_0_3_v2' ? (
          <AskExtension {...props} />
        ) : (
          <p className="mu-note">{t('extensionOffline')}</p>
        ))}
      {canCancelPawn(contract) && (
        <NoteForm
          className="space-y-4 border-t border-slate-200 pt-4"
          formLabel={t('cancelRequest')}
          label={t('customerDetails')}
          submitLabel={t('cancelRequest')}
          buttonClassName="mu-button"
          isBusy={isBusy}
          onSend={(details) => {
            take({ action: 'cancel', expectedVersion: version, details });
          }}
        />
      )}
    </>
  );
};
