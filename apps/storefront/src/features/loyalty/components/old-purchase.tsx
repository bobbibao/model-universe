import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useState } from 'react';
import { DateTimeInput } from '@/components/forms/date-time-input/date-time-input';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useToast } from '@/components/feedback/toast';
import { evidenceTypes } from '@/features/requests/utils/evidence';
import { useEvidence } from '@/features/requests/hooks/use-evidence';
import { useSending } from '@/features/session/hooks/use-sending';
import { useShopFormat } from '@/hooks/use-shop-format';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { Membership } from '../utils/membership';

const REFERENCE_MIN = 8;
const REFERENCE_MAX = 128;
const NOTE_MAX = 1000;
const MAX_FILES = 12;

export interface IOldPurchaseProps {
  readonly claims: Membership['claims'];
  readonly onSent: () => Promise<void>;
}

/** Points for something bought before the account was there, matching today's membership-claim details block. */
export const OldPurchase = ({ claims, onSent }: IOldPurchaseProps) => {
  const t = useTranslations('loyalty');
  const common = useTranslations('common');
  const { money } = useShopFormat();
  const { notify } = useToast();
  const evidence = useEvidence('loyalty_claim');
  const { isSending, send } = useSending();
  const { files, isUploading, problem } = evidence;
  const isBusy = isSending || isUploading;

  useEffect(() => {
    if (problem !== undefined) notify({ tone: 'danger', title: problem });
  }, [problem, notify]);

  const [reference, setReference] = useState('');
  const [day, setDay] = useState('');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const transactionReference = reference.trim();
    const claimedVnd = Number(amountText);
    await send(async () => {
      const body = {
        ...{ transactionReference, transactionDate: day, claimedVnd, evidenceIds: evidence.ids },
        ...(note.trim() === '' ? {} : { note: note.trim() }),
      };
      await answerOf(visitorApi().POST('/api/v1/loyalty/claims', { body }));
      setReference('');
      setDay('');
      setAmountText('');
      setNote('');
      evidence.clear();
      notify({ tone: 'success', title: t('claimSent') });
      await onSent();
    });
  };

  return (
    <details className="membership-how membership-claim">
      <summary>
        <PromoIcon name="package" size={18} />
        {t('historical')}
      </summary>
      <p>{t('historicalNote')}</p>
      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <label className="mu-field">
          {t('transactionReference')}
          <input
            name="transactionReference"
            autoComplete="off"
            minLength={REFERENCE_MIN}
            maxLength={REFERENCE_MAX}
            required
            value={reference}
            onChange={(event) => {
              setReference(event.target.value);
            }}
          />
        </label>
        <label className="mu-field">
          {t('transactionDate')}
          <DateTimeInput name="transactionDate" required value={day} onValue={setDay} />
        </label>
        <label className="mu-field">
          {t('claimedAmount')}
          <input
            type="number"
            inputMode="numeric"
            step="1"
            min="1"
            name="claimedVnd"
            required
            value={amountText}
            onChange={(event) => {
              setAmountText(event.target.value);
            }}
          />
        </label>
        <label className="mu-field">
          {t('note')}
          <textarea
            name="note"
            maxLength={NOTE_MAX}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
        </label>
        <label className="mu-field">
          {t('evidence')}
          <input
            disabled={isBusy || files.length >= MAX_FILES}
            type="file"
            accept={evidenceTypes('loyalty_claim').join(',')}
            onChange={({ target }) => {
              const file = target.files?.[0];
              if (file)
                void evidence.add(file).finally(() => {
                  // The same file can be chosen again.
                  target.value = '';
                });
            }}
          />
        </label>
        {files.map(({ id, name }) => (
          <p key={id} className="mu-note flex items-center justify-between gap-3">
            <span className="min-w-0 break-all">{name}</span>
            <button
              type="button"
              className="underline"
              onClick={() => {
                evidence.remove(id);
              }}
            >
              {common('remove')}
            </button>
          </p>
        ))}
        {files.length === 0 ? <p className="mu-note">{t('evidenceNeeded')}</p> : null}
        <button type="submit" className="mu-button" disabled={isBusy || files.length === 0}>
          {t('submitClaim')}
        </button>
      </form>
      {claims.map((claim) => (
        <p key={claim.id} className="mu-note mt-4">
          #{claim.id} · {claim.transactionReference} · {money(claim.claimedVnd)} · {t(`status.${claim.status}`)}
          {claim.reviewReason ? ` · ${claim.reviewReason}` : null}
        </p>
      ))}
    </details>
  );
};
