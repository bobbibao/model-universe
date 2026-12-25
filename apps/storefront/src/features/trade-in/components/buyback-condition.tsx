'use client';

import { buybackMarginOf } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Buyback } from '../utils/trade-in';

type Issues = Buyback['declaredIssues'];

const IssueList = ({ issues }: { readonly issues: Issues }) => {
  const t = useTranslations('buybackV2');
  if (issues.length === 0)
    return (
      <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
        <span>{t('noIssues')}</span>
      </div>
    );
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {issues.map(({ type, quantity, description }) => (
        <span
          key={`${type}-${description}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          <span>
            {t(`issueTypes.${type}`)} × {quantity}
          </span>
          {description ? <span className="text-[11px] text-rose-600 dark:text-rose-400">({description})</span> : null}
        </span>
      ))}
    </div>
  );
};

/** The rules that keep a margin of S. Older requests keep the rule they were quoted with. */
const MARGIN_RULES: ReadonlySet<string> = new Set([
  'buyback-margin-2026-10-26',
  'buyback-condition-combination-2026-10-27',
]);
const SHARE_RULE = 'buyback-17';
const PERCENT = 100;

const EstimateCard = ({ estimate }: { readonly estimate: NonNullable<Buyback['estimate']> }) => {
  const t = useTranslations('buybackV2');
  const { money } = useShopFormat();
  const [isFormulaShown, setIsFormulaShown] = useState(false);
  const { estimateVnd, manualReview, referencePriceVnd, ruleVersion } = estimate;
  const isShare = ruleVersion === SHARE_RULE;
  const isLegacy = !isShare && !MARGIN_RULES.has(ruleVersion);
  const isPriced = estimateVnd !== null && manualReview === null;

  const rate = (): string => {
    if (isShare) return '17% × S';
    if (!referencePriceVnd) return '—';
    const { basisPoints, marginVnd } = buybackMarginOf(referencePriceVnd);
    return `${String(basisPoints / PERCENT)}% × S (−${money(marginVnd)})`;
  };

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-strokedark dark:bg-boxdark">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold text-slate-400">{t('estimate.total')}</span>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span
              className={
                isPriced
                  ? 'font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400'
                  : 'text-base font-semibold text-slate-700 dark:text-slate-200'
              }
            >
              {isPriced ? money(estimateVnd) : t('estimate.manual')}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div>
            <span className="text-xs font-semibold text-slate-400 block">
              {t(isLegacy ? 'estimate.legacyReference' : 'estimate.reference')}
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {referencePriceVnd === null ? '—' : money(referencePriceVnd)}
            </span>
          </div>
          <span className="text-slate-300 dark:text-slate-600">•</span>
          <div>
            <span className="text-xs font-semibold text-slate-400 block">
              {t(isShare ? 'estimate.b17Rate' : 'estimate.rate')}
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-200">{rate()}</span>
          </div>
        </div>
      </div>
      {manualReview === null ? null : (
        <div className="mt-2.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {t(`estimate.reasons.${manualReview}`)}
        </div>
      )}
      <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] dark:border-strokedark">
        <button
          type="button"
          onClick={() => {
            setIsFormulaShown(!isFormulaShown);
          }}
          aria-expanded={isFormulaShown}
          className="font-semibold text-slate-800 hover:underline max-[640px]:min-h-11 dark:text-slate-400"
        >
          {t(isFormulaShown ? 'compare.hideFormula' : 'compare.showFormula')}
        </button>
        {isFormulaShown && (
          <p className="mt-1 leading-relaxed text-slate-500 dark:text-slate-400">{t('estimate.note')}</p>
        )}
      </div>
    </div>
  );
};

const LOOKS = {
  matching: {
    badge:
      'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  different: {
    badge:
      'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  clean: {
    panel: 'border-emerald-100 bg-emerald-50/40 dark:border-emerald-950/50 dark:bg-emerald-950/20',
    count: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300',
  },
  faulty: {
    panel: 'border-amber-100 bg-amber-50/40 dark:border-amber-950/50 dark:bg-amber-950/20',
    count: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300',
  },
} as const;

interface IComparisonProps {
  readonly request: Buyback;
  readonly comparison: NonNullable<Buyback['comparison']>;
}

/** What the customer declared next to what the shop found. */
const Comparison = ({ request, comparison }: IComparisonProps) => {
  const t = useTranslations('buybackV2');
  const { money } = useShopFormat();
  const { declaredIssueCount, inspectedIssueCount, newIssueCount, resolvedIssueCount } = comparison;
  const isMatching = inspectedIssueCount === 0 && newIssueCount === 0;
  const look = LOOKS[isMatching ? 'matching' : 'different'];
  const found = LOOKS[inspectedIssueCount === 0 ? 'clean' : 'faulty'];

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-strokedark dark:bg-boxdark space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-strokedark">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('compare.title')}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('compare.sub')}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${look.badge}`}>
          <span className={`h-2 w-2 rounded-full ${look.dot}`} />
          {isMatching ? t('compare.match') : t('compare.differs', { count: newIssueCount })}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-strokedark dark:bg-meta-4/20">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {t('compare.customerDeclared')}
            </span>
            <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-meta-4 dark:text-slate-300">
              {t('compare.issues', { count: declaredIssueCount })}
            </span>
          </div>
          <IssueList issues={request.declaredIssues} />
        </div>
        <div className={`rounded-xl border p-3 ${found.panel}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{t('compare.inspected')}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${found.count}`}>
              {t('compare.issues', { count: inspectedIssueCount })}
            </span>
          </div>
          <IssueList issues={request.inspectedIssues ?? []} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100/80 px-3.5 py-2 text-xs dark:bg-meta-4/40">
        <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-400">
          <span>
            {t('compare.newIssues')} <strong className="text-slate-800 dark:text-slate-200">{newIssueCount}</strong>
          </span>
          <span>•</span>
          <span>
            {t('compare.dropped')} <strong className="text-slate-800 dark:text-slate-200">{resolvedIssueCount}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
          <span>{t('compare.deductionDiff')}</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">
            {money(comparison.deductionDifferenceVnd)}
          </span>
        </div>
      </div>
      <ReviewRequest text={request.reviewRequest} />
      {request.inspection ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-strokedark dark:bg-meta-4/30 dark:text-slate-300">
          <span className="font-bold text-slate-800 dark:text-white">{t('compare.inspectionNote')}</span>{' '}
          <span className="whitespace-pre-line">{request.inspection}</span>
        </div>
      ) : null}
    </div>
  );
};

/** What the customer asked the shop to look at again. */
const ReviewRequest = ({ text }: { readonly text: string | null }) => {
  const t = useTranslations('buybackV2');
  if (!text) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
      <span className="font-bold">{t('compare.reviewRequest')}</span> <span>{text}</span>
    </div>
  );
};

/** What is known about the price: the estimate, the declared condition and what the inspection found. */
export const BuybackCondition = ({ request }: { readonly request: Buyback }) => {
  const t = useTranslations('buybackV2');
  const tCondition = useTranslations('itemCondition');
  const { comparison, declaredIssues, estimate, evidenceRequest, reviewRequest, status } = request;
  return (
    <div className="space-y-4">
      {estimate ? (
        <EstimateCard estimate={estimate} />
      ) : (
        <p className="text-xs text-slate-500">{tCondition('shopQuotes')}</p>
      )}
      {evidenceRequest && status === 'need_more_evidence' ? (
        <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/60 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <span className="font-bold">{t('evidenceRequested')}:</span> {evidenceRequest}
        </div>
      ) : null}
      {comparison ? (
        <Comparison request={request} comparison={comparison} />
      ) : (
        <>
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-strokedark dark:bg-boxdark space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-400">
                {t('compare.customerDeclaredCount', { count: declaredIssues.length })}
              </h4>
            </div>
            <IssueList issues={declaredIssues} />
          </div>
          <ReviewRequest text={reviewRequest} />
        </>
      )}
    </div>
  );
};
