import { earnedPoints } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { DateTimeInput } from '@/components/forms/date-time-input/date-time-input';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useToast } from '@/components/feedback/toast';
import { evidenceTypes } from '@/features/requests/utils/evidence';
import { type Evidence, useEvidence } from '@/features/requests/hooks/use-evidence';
import { useSending } from '@/features/session/hooks/use-sending';
import { useShopFormat } from '@/hooks/use-shop-format';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { Membership } from '../utils/membership';

const MAX_FILES = 12;
type Claim = Membership['claims'][number];
export interface IOldPurchaseProps {
  readonly claims: Membership['claims'];
  readonly onSent: () => Promise<void>;
}

const Proof = ({ evidence, isBusy }: { readonly evidence: Evidence; readonly isBusy: boolean }) => {
  const t = useTranslations('loyalty');
  const common = useTranslations('common');
  const { files, problem } = evidence;
  const { notify } = useToast();
  return (
    <>
      <label className="mu-field">
        {t('evidence')}
        <input
          type="file"
          multiple
          disabled={isBusy || files.length >= MAX_FILES}
          accept={evidenceTypes('loyalty_claim').join(',')}
          onChange={({ target }) => {
            const chosen = Array.from(target.files ?? []);
            target.value = '';
            if (chosen.length + files.length > MAX_FILES) {
              notify({ tone: 'danger', title: t('tooManyFiles', { max: MAX_FILES }) });
              return;
            }
            void (async () => {
              for (const file of chosen) await evidence.add(file);
            })();
          }}
        />
      </label>
      {problem && <p role="alert">{problem}</p>}
      {files.map(({ id, name }) => (
        <p key={id} className="mu-note flex justify-between gap-3">
          <span className="break-all">{name}</span>
          <button
            type="button"
            disabled={isBusy}
            className="underline"
            onClick={() => {
              evidence.remove(id);
            }}
          >
            {common('remove')}
          </button>
        </p>
      ))}
      {files.length === 0 && <p className="mu-note">{t('evidenceNeeded')}</p>}
    </>
  );
};

const SentClaim = ({ claim, onSent }: { readonly claim: Claim; readonly onSent: IOldPurchaseProps['onSent'] }) => {
  const t = useTranslations('loyalty');
  const { money, date } = useShopFormat();
  const evidence = useEvidence('loyalty_claim');
  const { send, isSending } = useSending();
  const isBusy = isSending || evidence.isUploading;
  const update = (action: 'cancel' | 'supplement') => {
    if (action === 'cancel' && !window.confirm(t('confirmCancel'))) return;
    void send(async () => {
      await answerOf(
        visitorApi().POST('/api/v1/loyalty/claims/{claimId}/update', {
          params: { path: { claimId: claim.id } },
          body: action === 'cancel' ? { action } : { action, evidenceIds: evidence.ids },
        }),
      );
      evidence.clear();
      await onSent();
    });
  };
  return (
    <li className="space-y-2 py-3 wrap-anywhere">
      <strong>
        #{claim.id} · {t(`status.${claim.status}`)}
      </strong>
      <p>
        {t('claimDate', { day: date(claim.createdAt) })} ·{' '}
        {claim.productName ?? claim.orderCode ?? claim.transactionReference}{' '}
        {claim.quantity ? ` × ${claim.quantity}` : ''}
      </p>
      <p>
        {money(claim.claimedVnd)} · {t('estimated', { points: earnedPoints(claim.claimedVnd) })}
      </p>
      {claim.recognizedVnd !== null && (
        <p>{t('confirmed', { amount: money(claim.recognizedVnd), points: claim.awardedPoints ?? 0 })}</p>
      )}
      {claim.reviewReason && <p>{claim.reviewReason}</p>}
      {claim.status === 'needs_evidence' && (
        <>
          <Proof evidence={evidence} isBusy={isBusy} />
          <button
            type="button"
            className="mu-button"
            disabled={isBusy || !evidence.ids.length}
            onClick={() => {
              update('supplement');
            }}
          >
            {t('supplement')}
          </button>
        </>
      )}
      {['submitted', 'checking', 'needs_evidence'].includes(claim.status) && (
        <button
          type="button"
          className="block underline"
          disabled={isBusy}
          onClick={() => {
            update('cancel');
          }}
        >
          {t('cancelClaim')}
        </button>
      )}
    </li>
  );
};

export const OldPurchase = ({ claims, onSent }: IOldPurchaseProps) => {
  const t = useTranslations('loyalty');
  const { notify } = useToast();
  const evidence = useEvidence('loyalty_claim');
  const { send, isSending } = useSending();
  const isBusy = isSending || evidence.isUploading;
  const [day, setDay] = useState('');
  const [amount, setAmount] = useState('');
  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const field = (key: string) => {
      const value = values.get(key);
      return typeof value === 'string' ? value.trim() || null : null;
    };
    const body = {
      productName: field('productName'),
      quantity: Number(field('quantity')),
      channel: field('channel'),
      orderCode: field('orderCode'),
      trackingCode: field('trackingCode'),
      transferCode: field('transferCode'),
      transactionDate: day,
      claimedVnd: Number(amount),
      note: field('note'),
      evidenceIds: evidence.ids,
    };
    await send(async () => {
      await answerOf(visitorApi().POST('/api/v1/loyalty/claims', { body }));
      form.reset();
      setDay('');
      setAmount('');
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
      {claims.length > 0 && (
        <section className="mx-4 mb-4 text-sm">
          <h3>{t('claimHistory')}</h3>
          <ul className="divide-y">
            {claims.map((claim) => (
              <SentClaim key={claim.id} claim={claim} onSent={onSent} />
            ))}
          </ul>
        </section>
      )}
      <p>{t('historicalNote')}</p>
      <form
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <fieldset className="min-w-0 space-y-3" disabled={isBusy}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="mu-field">
              {t('productName')}
              <input name="productName" required maxLength={255} />
            </label>
            <label className="mu-field">
              {t('quantity')}
              <input name="quantity" type="number" min="1" step="1" required defaultValue="1" />
            </label>
            <label className="mu-field">
              {t('transactionDate')}
              <DateTimeInput name="transactionDate" required value={day} onValue={setDay} />
            </label>
            <label className="mu-field">
              {t('channel')}
              <input name="channel" placeholder={t('channels')} maxLength={80} />
            </label>
            <label className="mu-field">
              {t('claimedAmount')}
              <input
                type="number"
                inputMode="numeric"
                step="1"
                min="1"
                max="2147483647"
                name="claimedVnd"
                required
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                }}
              />
            </label>
            <div className="self-center" aria-live="polite">
              <strong>{t('estimated', { points: earnedPoints(Number(amount)) })}</strong>
              <p>{t('estimateNote')}</p>
            </div>
            {(['orderCode', 'transferCode', 'trackingCode'] as const).map((key) => (
              <label key={key} className="mu-field">
                {t(key)}
                <input name={key} maxLength={128} />
              </label>
            ))}
            <label className="mu-field">
              {t('note')}
              <textarea name="note" maxLength={1000} />
            </label>
          </div>
          <Proof evidence={evidence} isBusy={isBusy} />
          <button type="submit" className="mu-button" disabled={isBusy || !evidence.ids.length}>
            {t('submitClaim')}
          </button>
        </fieldset>
      </form>
    </details>
  );
};
