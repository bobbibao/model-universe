'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { EvidenceUploader } from '@/features/requests/components/evidence-uploader';
import type { IUploadedFile } from '@/features/requests/utils/evidence';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Buyback, Pawn } from '../utils/trade-in';

const TONES = {
  resolved: {
    badge:
      'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  rejected: {
    badge:
      'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  needs_evidence: {
    badge:
      'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  pending: {
    badge:
      'border border-slate-200 bg-slate-100 text-slate-600 dark:border-strokedark dark:bg-meta-4 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
} as const;

interface IMoreEvidenceProps {
  readonly purpose: 'buyback' | 'pawn';
  readonly isBusy: boolean;
  readonly onSend: (evidenceIds: number[]) => void;
}

const MoreEvidence = ({ purpose, isBusy, onSend }: IMoreEvidenceProps) => {
  const t = useTranslations('serviceForm.conditionCase');
  const [files, setFiles] = useState<readonly IUploadedFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  return (
    <div>
      <EvidenceUploader purpose={purpose} files={files} onFiles={setFiles} onUploading={setIsUploading} />
      <button
        type="button"
        className="mu-button"
        disabled={isBusy || isUploading || files.length === 0}
        onClick={() => {
          onSend(files.map(({ id }) => id));
        }}
      >
        {t('sendEvidence')}
      </button>
    </div>
  );
};

export interface IConditionCaseProps extends IMoreEvidenceProps {
  readonly request: Pick<Buyback | Pawn, 'conditionCase' | 'conditionCaseStatus' | 'conditionCaseReviewNote'>;
}

/** The exact conditions the price stands for, and what the shop decided about them. */
export const ConditionCase = ({ request, ...evidence }: IConditionCaseProps) => {
  const t = useTranslations('serviceForm.conditionCase');
  const tForm = useTranslations('serviceForm');
  const { money } = useShopFormat();
  const { conditionCase, conditionCaseStatus, conditionCaseReviewNote } = request;
  if (!conditionCase) return null;
  const { itemTypeKey, labels, productId, salePriceVnd, otherCondition } = conditionCase;
  const status = conditionCaseStatus ?? 'pending';

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-strokedark dark:bg-boxdark">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-strokedark">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('title')}</h3>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${TONES[status].badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${TONES[status].dot}`} />
          {t(`status.${status}`)}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-bold text-white shadow-2xs">
          {t(`itemTypes.${itemTypeKey}`)}
        </span>
        {labels.map((label) => (
          <span
            key={label}
            className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-strokedark dark:bg-meta-4/40 dark:text-slate-200"
          >
            {label}
          </span>
        ))}
        {labels.length === 0 && (
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            {tForm('noIssues')}
          </span>
        )}
      </div>
      {productId === null ? null : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/50 p-2.5 text-xs dark:border-slate-950 dark:bg-slate-950/20">
          {salePriceVnd === null ? null : (
            <span className="font-mono font-extrabold text-slate-950 dark:text-slate-200">
              {t('salePrice')}: {money(salePriceVnd)}
            </span>
          )}
          <Link
            href={`/shop/product/${String(productId)}`}
            className="font-bold text-slate-800 hover:underline dark:text-slate-400"
            target="_blank"
          >
            {t('viewModel')} ↗
          </Link>
        </div>
      )}
      {conditionCaseReviewNote ? (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <span className="font-bold">{t('reviewNote')} </span>
          <span>{conditionCaseReviewNote}</span>
        </div>
      ) : null}
      {status === 'needs_evidence' && <MoreEvidence {...evidence} />}
      {otherCondition ? <blockquote>{otherCondition}</blockquote> : null}
    </div>
  );
};
