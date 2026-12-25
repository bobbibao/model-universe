'use client';

import type { paths } from '@mu/api-client';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { evidenceTypeOf, evidenceTypes, uploadEvidence } from '@/features/requests/utils/evidence';
import { useShopFormat } from '@/lib/use-shop-format';
import { NoteForm } from './note-form';
import { type Buyback, canCancelBuyback, sideOf } from '../utils/trade-in';

const TRACKING_MAX = 255;
const MAX_FILES = 12;

export type BuybackStep =
  paths['/api/v1/buyback/{requestId}/actions']['post']['requestBody']['content']['application/json'];

interface IStepProps {
  readonly request: Buyback;
  readonly isBusy: boolean;
  readonly take: (body: BuybackStep) => void;
}

/** The photos or the video the shop asked for. */
const AddEvidence = ({ request: { version }, isBusy, take }: IStepProps) => {
  const t = useTranslations('buybackV2');
  const tRequests = useTranslations('requests');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [files, setFiles] = useState<readonly File[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    setIsUploading(true);
    try {
      const evidenceIds: number[] = [];
      for (const file of files.slice(0, MAX_FILES)) {
        const mimeType = evidenceTypeOf('buyback', file);
        if (mimeType) evidenceIds.push((await uploadEvidence('buyback', file, mimeType)).id);
        else notify({ tone: 'danger', title: tRequests('photoOrVideoOnly') });
      }
      if (evidenceIds.length > 0) take({ action: 'add_evidence', expectedVersion: version, evidenceIds });
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <form className="space-y-3" onSubmit={(event) => void send(event)}>
      <label className="mu-field">
        {t('addEvidence')}
        <input
          type="file"
          multiple
          required
          accept={evidenceTypes('buyback').join(',')}
          onChange={(event) => {
            setFiles([...(event.target.files ?? [])]);
          }}
        />
      </label>
      <button type="submit" className="mu-button" disabled={isBusy || isUploading}>
        {t('sendEvidence')}
      </button>
    </form>
  );
};

const SendItem = ({ request: { version }, isBusy, take }: IStepProps) => {
  const t = useTranslations('buyback');
  const [tracking, setTracking] = useState('');
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const inboundReference = tracking.trim();
    if (inboundReference !== '')
      take({ action: 'send_item', expectedVersion: version, inboundReference, inboundCod: false });
  };
  return (
    <form className="space-y-4" onSubmit={submit}>
      <label className="mu-field">
        {t('tracking')}
        <input
          name="inboundReference"
          maxLength={TRACKING_MAX}
          required
          value={tracking}
          onChange={(event) => {
            setTracking(event.target.value);
          }}
        />
      </label>
      <p className="mu-note">{t('codNote')}</p>
      <button type="submit" className="mu-button" disabled={isBusy}>
        {t('sendItem')}
      </button>
    </form>
  );
};

/** What the customer decides once the shop has seen the unit. */
const FinalDecision = ({ request: { status, version }, isBusy, take }: IStepProps) => {
  const t = useTranslations('buyback');
  return (
    <div className="space-y-4">
      <p className="mu-note">{t('acceptNote')}</p>
      {status === 'awaiting_acceptance' && (
        <button
          type="button"
          className="mu-button"
          disabled={isBusy}
          onClick={() => {
            take({ action: 'accept', expectedVersion: version });
          }}
        >
          {t('accept')}
        </button>
      )}
      <NoteForm
        label={t('rejectReason')}
        submitLabel={t('reject')}
        isBusy={isBusy}
        onSend={(details) => {
          take({ action: 'reject', expectedVersion: version, details });
        }}
      />
    </div>
  );
};

const DECIDED: ReadonlySet<Buyback['status']> = new Set(['awaiting_acceptance', 'awaiting_payout']);

/** A trade settles the difference, either way or none, and hands over the product of the shop. */
const useNextText = ({ status, tradeQuote }: Buyback): string => {
  const t = useTranslations('buyback');
  const { money } = useShopFormat();
  const differenceVnd = tradeQuote?.differenceVnd ?? null;
  if (differenceVnd === null || !DECIDED.has(status)) return t(`next.customer.${status}`);
  const key = status === 'awaiting_acceptance' ? 'awaiting_acceptance' : sideOf(differenceVnd);
  return t(`nextTrade.customer.${key}`, { amount: money(Math.abs(differenceVnd)) });
};

/** What happens next, with the forms of this state only. */
export const BuybackSteps = (props: IStepProps) => {
  const { request, isBusy, take } = props;
  const { status, version: expectedVersion, conditionCaseStatus, returnTerms } = request;
  const t = useTranslations('buyback');
  const tPrice = useTranslations('buybackV2');
  const nextText = useNextText(request);

  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-strokedark dark:bg-meta-4/20">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('nextStep')}</h3>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{nextText}</p>
      <div className="mt-4 space-y-5 empty:hidden">
        <div className="space-y-5">
          {status === 'need_more_evidence' && conditionCaseStatus !== 'needs_evidence' && <AddEvidence {...props} />}
          {status === 'awaiting_acceptance' && (
            <NoteForm
              label={tPrice('requestReview')}
              submitLabel={tPrice('requestReviewButton')}
              isBusy={isBusy}
              onSend={(details) => {
                take({ action: 'request_review', expectedVersion, details });
              }}
            />
          )}
        </div>
        {status === 'quoted' && <SendItem {...props} />}
        {(status === 'awaiting_acceptance' || status === 'reinspection_requested') && <FinalDecision {...props} />}
        {status === 'returning' && returnTerms && !returnTerms.accepted && (
          <button
            type="button"
            className="mu-button"
            disabled={isBusy}
            onClick={() => {
              take({ action: 'accept_return', expectedVersion });
            }}
          >
            {t('acceptReturn')}
          </button>
        )}
      </div>
      {canCancelBuyback(request) && (
        <details className="mt-4 border-t border-slate-200 pt-3 dark:border-strokedark">
          <summary className="cursor-pointer text-sm text-slate-600 dark:text-slate-300">{t('cancelSection')}</summary>
          <NoteForm
            className="mt-3 space-y-4"
            buttonClassName="mu-button"
            label={t('details')}
            submitLabel={t('cancelRequest')}
            isBusy={isBusy}
            onSend={(details) => {
              take({ action: 'cancel', expectedVersion, details });
            }}
          />
        </details>
      )}
    </section>
  );
};
