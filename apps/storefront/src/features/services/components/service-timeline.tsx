'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Buyback } from '@/features/trade-in/utils/trade-in';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';

const STEPS = ['submitted', 'quoted', 'awaiting_item', 'inspecting', 'awaiting_acceptance', 'completed'] as const;
const LAST_STEP = STEPS.length - 1;

/** The steps behind a request in each state. After a quote the shop waits for the parcel. */
const STEPS_DONE: Partial<Record<Buyback['status'], number>> = {
  ...{ quoted: 2, awaiting_item: 2, inspecting: 3, reinspection_requested: 3 },
  ...{ awaiting_acceptance: 4, awaiting_payout: 5, completed: 6 },
};

const textOf = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null ? { ...value } : {};

/** What the shop wrote down for a step: an amount, notes and references. */
const factsOf = (details: Readonly<Record<string, unknown>>) => {
  const offer = recordOf(details.offer ?? details.acceptedOffer);
  const terms = recordOf(details.returnTerms ?? details.acceptedReturnTerms);
  return {
    offerVnd: typeof offer.amountVnd === 'number' ? offer.amountVnd : undefined,
    offerDetails: textOf(offer.details),
    amountVnd: typeof details.amountVnd === 'number' ? details.amountVnd : undefined,
    notes: [details.reason, details.inspection, details.note, terms.details]
      .map(textOf)
      .filter((note) => note !== undefined),
    references: [details.externalReference, details.inboundReference, details.tracking]
      .map(textOf)
      .filter((reference) => reference !== undefined),
  };
};

export interface IServiceTimelineProps {
  readonly status: Buyback['status'];
  readonly events: Buyback['events'];
}

export const ServiceTimeline = ({ status, events }: IServiceTimelineProps) => {
  const t = useTranslations('buyback');
  const p = useTranslations('serviceProgress');
  const { money } = useShopFormat();
  const { clock, dateTime } = useShownTime();
  const [isLogOpen, setIsLogOpen] = useState(false);
  const latest = events.at(-1);

  const currentStep = STEPS_DONE[status] ?? 0;
  const isCancelled = status === 'cancelled';
  const isReturning = status === 'returning';

  return (
    <div
      className={`service-timeline rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-2xs dark:border-strokedark dark:bg-boxdark`}
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-strokedark">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{p('title')}</h3>

        {isCancelled && (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-meta-4 dark:text-slate-300">
            {p('ended')}
          </span>
        )}
        {isReturning && (
          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            {p('returning')}
          </span>
        )}
      </div>
      <div className="py-2.5">
        <div className="relative flex items-start">
          <div
            className="absolute top-3.5 h-0.5 bg-slate-200 dark:bg-slate-700 -z-0"
            style={{ left: `${50 / STEPS.length}%`, right: `${50 / STEPS.length}%` }}
          />
          <div
            className="absolute top-3.5 h-0.5 bg-emerald-500 transition-all duration-500 -z-0"
            style={{
              left: `${50 / STEPS.length}%`,
              width: `${(Math.min(1, Math.max(0, currentStep / LAST_STEP)) * (100 * LAST_STEP)) / STEPS.length}%`,
            }}
          />

          {STEPS.map((step, idx) => {
            const isCompleted = idx < currentStep || (idx === LAST_STEP && status === 'completed');
            const isCurrent = idx === currentStep && status !== 'completed' && !isCancelled;

            return (
              <div key={step} className="relative z-10 flex min-w-0 flex-1 flex-col items-center px-0.5 text-center">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold transition-all duration-300 ${
                    isCompleted
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : isCurrent
                        ? 'bg-slate-900 text-white ring-2 ring-slate-900/20 shadow-xs dark:bg-white dark:text-slate-900'
                        : 'bg-white border-2 border-slate-300 text-slate-400 dark:bg-boxdark dark:border-slate-600'
                  }`}
                >
                  {isCompleted ? '✓' : idx + 1}
                </div>
                <span
                  className={`mt-1.5 break-words text-[11px] font-semibold leading-tight ${
                    isCurrent
                      ? 'text-slate-900 dark:text-white font-bold'
                      : isCompleted
                        ? 'text-slate-700 dark:text-slate-200'
                        : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {p(`steps.${step}.title`)}
                </span>
                <span className="hidden sm:block text-[9px] text-slate-400 line-clamp-1 dark:text-slate-500 mt-0.5">
                  {p(`steps.${step}.desc`)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {latest && (
        <div className="mt-2 border-t border-slate-100 pt-3 dark:border-strokedark">
          <div className="flex items-center justify-between max-[640px]:flex-wrap max-[640px]:gap-x-3">
            <button
              type="button"
              onClick={() => {
                setIsLogOpen(!isLogOpen);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:underline dark:text-slate-400 max-[640px]:min-h-11"
            >
              <span>{p(isLogOpen ? 'hideLog' : 'showLog')}</span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] text-slate-600 dark:bg-meta-4 dark:text-slate-300">
                {events.length}
              </span>
            </button>
            <span className="text-[11px] text-slate-400">{p('lastUpdate', { time: clock(latest.createdAt) })}</span>
          </div>

          {isLogOpen && (
            <ol className="mt-4 space-y-3 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700 pl-8">
              {events.map(({ id, action, details, createdAt }) => {
                const { offerVnd, offerDetails, amountVnd, notes, references } = factsOf(details);
                return (
                  <li key={id} className="relative text-xs">
                    <span className="absolute -left-8 top-1 h-3 w-3 rounded-full border-2 border-white bg-slate-800 dark:border-boxdark" />

                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-strokedark dark:bg-meta-4/30">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {t.has(`events.${action}`) ? t(`events.${action}`) : action}
                        </span>
                        <span className="text-[11px] text-slate-400">{dateTime(createdAt)}</span>
                      </div>

                      {offerVnd === undefined ? null : (
                        <p className="mt-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          {p('agreedPrice', { amount: money(offerVnd) })}
                          {offerDetails ? ` · ${offerDetails}` : ''}
                        </p>
                      )}

                      {amountVnd === undefined ? null : (
                        <p className="mt-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          {p('amount', { amount: money(amountVnd) })}
                        </p>
                      )}

                      {notes.map((note) => (
                        <p key={note} className="mt-1 text-slate-600 dark:text-slate-300 whitespace-pre-line">
                          {note}
                        </p>
                      ))}

                      {references.map((ref) => (
                        <p key={ref} className="mt-1 font-mono text-[11px] text-slate-500">
                          {p('reference', { ref })}
                        </p>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
};
