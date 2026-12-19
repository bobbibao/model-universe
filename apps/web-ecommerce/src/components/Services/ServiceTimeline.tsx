'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { formatVND } from '@/shared/server/utils/utils';

export interface ServiceEvent {
  id: number;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ServiceTimelineProps {
  status: string;
  events?: ServiceEvent[];
  mode?: 'buyback' | 'trade' | 'pawn';
  className?: string;
}

const BUYBACK_STEPS = [
  { key: 'submitted' },
  { key: 'quoted' },
  { key: 'awaiting_item' },
  { key: 'inspecting' },
  { key: 'awaiting_acceptance' },
  { key: 'completed' },
];

function getStepIndex(status: string): number {
  switch (status) {
    case 'submitted':
    case 'need_more_evidence':
      return 0;
    // A preliminary quote is sent: the next step is the customer's parcel.
    case 'quoted':
    case 'awaiting_item':
      return 2;
    case 'inspecting':
    case 'reinspection_requested':
      return 3;
    case 'awaiting_acceptance':
      return 4;
    case 'awaiting_payout':
      return 5;
    case 'completed':
      return 6;
    default:
      return 0;
  }
}

export default function ServiceTimeline({
  status,
  events = [],
  mode = 'buyback',
  className = '',
}: ServiceTimelineProps) {
  const t = useTranslations('buyback'),
    p = useTranslations('serviceProgress');
  const locale = useLocale();
  const [showAllEvents, setShowAllEvents] = useState(false);

  const currentStep = getStepIndex(status);
  const isCancelled = status === 'cancelled';
  const isReturning = status === 'returning';

  return (
    <div className={`service-timeline rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-2xs dark:border-strokedark dark:bg-boxdark ${className}`}>
      {/* Header */}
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

      {/* Visual Stepper Bar */}
      {/* Six equal columns that fit any width, so no step is cut off on a phone or beside the admin list. */}
      <div className="py-2.5">
        <div className="relative flex items-start">
          {/* Connector Line Background: from the first circle's centre to the last one's */}
          <div
            className="absolute top-3.5 h-0.5 bg-slate-200 dark:bg-slate-700 -z-0"
            style={{ left: `${50 / BUYBACK_STEPS.length}%`, right: `${50 / BUYBACK_STEPS.length}%` }}
          />

          {/* Active Connector Line Fill */}
          <div
            className="absolute top-3.5 h-0.5 bg-emerald-500 transition-all duration-500 -z-0"
            style={{
              left: `${50 / BUYBACK_STEPS.length}%`,
              width: `${(Math.min(1, Math.max(0, currentStep / (BUYBACK_STEPS.length - 1))) * (100 * (BUYBACK_STEPS.length - 1))) / BUYBACK_STEPS.length}%`,
            }}
          />

          {BUYBACK_STEPS.map((step, idx) => {
            const isCompleted = idx < currentStep || (idx === 5 && status === 'completed');
            const isCurrent = idx === currentStep && status !== 'completed' && !isCancelled;

            return (
              <div
                key={step.key}
                className="relative z-10 flex min-w-0 flex-1 flex-col items-center px-0.5 text-center"
              >
                {/* Node Circle */}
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

                {/* Step Labels */}
                <span
                  className={`mt-1.5 break-words text-[11px] font-semibold leading-tight ${
                    isCurrent
                      ? 'text-slate-900 dark:text-white font-bold'
                      : isCompleted
                      ? 'text-slate-700 dark:text-slate-200'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {p(`steps.${step.key}.title`)}
                </span>
                <span className="hidden sm:block text-[9px] text-slate-400 line-clamp-1 dark:text-slate-500 mt-0.5">
                  {p(`steps.${step.key}.desc`)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Events Activity Feed */}
      {events && events.length > 0 && (
        <div className="mt-2 border-t border-slate-100 pt-3 dark:border-strokedark">
          <div className="flex items-center justify-between max-[640px]:flex-wrap max-[640px]:gap-x-3">
            <button
              type="button"
              onClick={() => setShowAllEvents(!showAllEvents)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:underline dark:text-slate-400 max-[640px]:min-h-11"
            >
              <span>{p(showAllEvents ? 'hideLog' : 'showLog')}</span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] text-slate-600 dark:bg-meta-4 dark:text-slate-300">
                {events.length}
              </span>
            </button>
            <span className="text-[11px] text-slate-400">
              {p('lastUpdate', {
                time: new Date(events[events.length - 1]?.createdAt || Date.now()).toLocaleTimeString(locale),
              })}
            </span>
          </div>

          {showAllEvents && (
            <ol className="mt-4 space-y-3 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700 pl-8">
              {events.map((event) => {
                const offer = (event.details.offer || event.details.acceptedOffer) as
                  | { amountVnd: number; details: string }
                  | undefined;
                const returnTerms = (event.details.returnTerms ||
                  event.details.acceptedReturnTerms) as { details: string } | undefined;
                const notes = [
                  event.details.reason,
                  event.details.inspection,
                  event.details.note,
                  returnTerms?.details,
                ].filter((v): v is string => typeof v === 'string');

                return (
                  <li key={event.id} className="relative text-xs">
                    {/* Event Dot */}
                    <span className="absolute -left-8 top-1 h-3 w-3 rounded-full border-2 border-white bg-slate-800 dark:border-boxdark" />

                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-strokedark dark:bg-meta-4/30">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {t(`events.${event.action}`)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(event.createdAt).toLocaleString(locale)}
                        </span>
                      </div>

                      {offer && (
                        <p className="mt-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          {p('agreedPrice', { amount: formatVND(offer.amountVnd, locale) })}
                          {offer.details ? ` · ${offer.details}` : ''}
                        </p>
                      )}

                      {typeof event.details.amountVnd === 'number' && (
                        <p className="mt-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          {p('amount', { amount: formatVND(event.details.amountVnd, locale) })}
                        </p>
                      )}

                      {notes.map((note, nIdx) => (
                        <p key={nIdx} className="mt-1 text-slate-600 dark:text-slate-300 whitespace-pre-line">
                          {note}
                        </p>
                      ))}

                      {[
                        event.details.externalReference,
                        event.details.inboundReference,
                        event.details.tracking,
                      ]
                        .filter((v): v is string => typeof v === 'string')
                        .map((ref, rIdx) => (
                          <p key={rIdx} className="mt-1 font-mono text-[11px] text-slate-500">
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
}

