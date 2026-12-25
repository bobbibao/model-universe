'use client';

import { Fragment, type ReactNode } from 'react';
import { ServiceStatusBadge } from '@/features/services/components/service-status-badge';
import type { ServiceStatus } from '@/features/services/utils/service-status';

export interface IRequestCard {
  readonly id: number;
  readonly code: string;
  readonly kind: string;
  readonly status: ServiceStatus;
  readonly statusText: string;
  readonly name: string;
  /** Its model code and the day it was sent. */
  readonly about: string;
  readonly price: { readonly label: string; readonly amount: string } | null;
  /** In place of a price. */
  readonly note: ReactNode;
}

interface IPagesProps {
  readonly page: number;
  readonly pages: number;
  readonly onPage: (page: number) => void;
  readonly previousLabel: string;
  readonly nextLabel: string;
}

const STEP_CLASS =
  'rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4';

/** The first page, the last one and those around this one. */
const Pages = ({ page, pages, onPage, previousLabel, nextLabel }: IPagesProps) => {
  const shown = Array.from({ length: pages }, (_, index) => index + 1).filter(
    (other) => other === 1 || other === pages || Math.abs(other - page) <= 1,
  );
  return (
    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs dark:border-strokedark/50 max-[640px]:gap-3 max-[640px]:[&>button]:min-h-11 max-[640px]:[&>button]:flex-1">
      <button
        type="button"
        onClick={() => {
          onPage(page - 1);
        }}
        disabled={page === 1}
        className={STEP_CLASS}
      >
        {previousLabel}
      </button>
      <div className="flex items-center gap-1 max-[640px]:hidden">
        {shown.map((other, index) => (
          <Fragment key={other}>
            {other - (shown[index - 1] ?? other) > 1 && <span className="px-0.5 text-slate-400">…</span>}
            <button
              type="button"
              onClick={() => {
                onPage(other);
              }}
              className={`min-w-[28px] rounded-lg px-2 py-1 text-xs font-bold transition-all ${
                page === other
                  ? 'bg-slate-800 text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4'
              }`}
            >
              {other}
            </button>
          </Fragment>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          onPage(page + 1);
        }}
        disabled={page === pages}
        className={STEP_CLASS}
      >
        {nextLabel}
      </button>
    </div>
  );
};

export interface IRequestCardsProps extends IPagesProps {
  readonly cards: readonly IRequestCard[];
  readonly selectedId: number | undefined;
  readonly isBusy: boolean;
  readonly onOpen: (id: number) => void;
  readonly showing: string;
  readonly pageText: string;
}

/** The requests of a customer, a page at a time; a tap opens one beside the list. */
export const RequestCards = ({
  cards,
  selectedId,
  isBusy,
  onOpen,
  showing,
  pageText,
  ...pages
}: IRequestCardsProps) => (
  <>
    <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-slate-400">
      <span>{showing}</span>
      {pages.pages > 1 && <span>{pageText}</span>}
    </div>
    <div className="space-y-2">
      {cards.map(({ id, code, kind, status, statusText, name, about, price, note }) => {
        const isSelected = selectedId === id;
        return (
          <button
            key={id}
            type="button"
            disabled={isBusy}
            aria-pressed={isSelected}
            onClick={() => {
              onOpen(id);
            }}
            className={`group relative w-full text-left rounded-xl p-2.5 sm:p-3 transition-all duration-150 border ${
              isSelected
                ? 'border-2 border-slate-800 bg-slate-50/50 shadow-xs ring-2 ring-slate-800/15 dark:bg-slate-950/30 dark:border-slate-600'
                : 'border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-2xs hover:bg-slate-50/50 dark:border-strokedark dark:bg-boxdark dark:hover:border-slate-500'
            }`}
          >
            {isSelected && (
              <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-slate-800 dark:bg-slate-400" />
            )}
            <div className="flex items-center justify-between gap-1.5 pl-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono text-[11px] font-black tracking-wide text-slate-950 bg-slate-100 dark:bg-slate-950 dark:text-slate-300 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-900">
                  {code}
                </span>
                <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded dark:bg-meta-4 dark:text-slate-300">
                  {kind}
                </span>
              </div>
              <ServiceStatusBadge status={status} label={statusText} size="sm" />
            </div>
            <h4 className="mt-1.5 pl-1 text-xs sm:text-sm font-bold text-slate-900 group-hover:text-slate-800 transition-colors truncate dark:text-white">
              {name}
            </h4>
            <div className="mt-1.5 pl-1 flex items-center justify-between text-[11px] text-slate-400">
              <span className="truncate max-w-[170px]">{about}</span>
              {price ? (
                <div className="flex items-baseline gap-1 shrink-0 ml-2">
                  <span className="text-[9px] font-medium text-slate-400">{price.label}</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono text-xs">
                    {price.amount}
                  </span>
                </div>
              ) : (
                note
              )}
            </div>
          </button>
        );
      })}
    </div>
    {pages.pages > 1 && <Pages {...pages} />}
  </>
);
