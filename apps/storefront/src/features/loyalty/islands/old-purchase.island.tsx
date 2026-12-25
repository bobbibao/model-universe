'use client';

import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { DateTimeInput } from '@/components/date-time-input/date-time-input';
import { PromoIcon } from '@/components/promo-icon';
import { useToast } from '@/components/toast';
import { useSending } from '@/features/account/use-sending';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import { useEvidence } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Membership } from '../membership';

const REFERENCE_MIN = 8;
const REFERENCE_MAX = 128;
const NOTE_MAX = 1000;

export interface IOldPurchaseIslandProps {
  readonly claims: Membership['claims'];
  readonly onSent: () => Promise<void>;
}

/** Points for something bought before the account was there, matching today's membership-claim details block. */
export const OldPurchaseIsland = ({ claims, onSent }: IOldPurchaseIslandProps) => {
  const t = useTranslations('loyalty');
  const { money } = useShopFormat();
  const { notify } = useToast();
  const evidence = useEvidence('loyalty_claim');
  const { isSending, problem, setProblem, send } = useSending();
  const [reference, setReference] = useState('');
  const [day, setDay] = useState('');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const transactionReference = reference.trim();
    const claimedVnd = Number(amountText);
    if (
      transactionReference.length < REFERENCE_MIN ||
      day === '' ||
      !Number.isFinite(claimedVnd) ||
      claimedVnd < 1
    ) {
      setProblem(t('claimIncomplete', { min: REFERENCE_MIN }));
      return;
    }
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
        noValidate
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
          <DateTimeInput
            type="date"
            name="transactionDate"
            required
            value={day}
            onChange={(event) => {
              setDay(event.target.value);
            }}
          />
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
        <EvidenceField evidence={evidence} label={t('evidence')} />
        {evidence.ids.length === 0 ? <p className="mu-note">{t('evidenceNeeded')}</p> : null}
        {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
        <button type="submit" className="mu-button" disabled={isSending || evidence.ids.length === 0}>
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
