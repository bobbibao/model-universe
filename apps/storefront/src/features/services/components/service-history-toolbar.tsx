'use client';

import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { LineIcon } from '@/components/line-icon';
import type { RequestGroup } from '@/features/trade-in/utils/request-groups';

const TABS = [
  { key: 'all', label: 'all' },
  { key: 'active', label: 'active' },
  { key: 'action_needed', label: 'actionNeeded' },
  { key: 'completed', label: 'completed' },
  { key: 'closed', label: 'closed' },
] as const;
export type HistoryTab = RequestGroup | 'all';

const colours = (backgroundColor: string, color: string, borderColor?: string): CSSProperties => ({
  ...{ backgroundColor, color },
  ...(borderColor !== undefined && { borderColor }),
});
const LOOKS = {
  plain: {
    className: '',
    pill: colours('#f1f5f9', '#334155', 'rgba(226, 232, 240, 0.9)'),
    badge: colours('#e2e8f0', '#1e293b'),
  },
  selected: {
    className: 'is-active ring-1 ring-slate-900/10',
    pill: colours('#102a43', '#ffffff', '#102a43'),
    badge: colours('rgba(255, 255, 255, 0.22)', '#ffffff'),
  },
  alert: {
    className: 'is-alert',
    pill: colours('#fffbeb', '#92400e', '#fcd34d'),
    badge: colours('#fde68a', '#78350f'),
  },
} as const;

export interface IServiceHistoryToolbarProps {
  readonly text: string;
  readonly onText: (text: string) => void;
  readonly tab: HistoryTab;
  readonly onTab: (tab: HistoryTab) => void;
  readonly counts: Readonly<Record<HistoryTab, number>>;
  /** What the tab of the requests that wait for the customer is called. */
  readonly actionLabel?: string | undefined;
  readonly placeholder?: string | undefined;
}

/** Finds a request by words, or by whom it waits for. */
export const ServiceHistoryToolbar = ({
  text,
  onText,
  tab: chosen,
  onTab,
  counts,
  actionLabel,
  placeholder,
}: IServiceHistoryToolbarProps) => {
  const t = useTranslations('serviceHistory');
  return (
    <div className="service-history-toolbar space-y-2.5">
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
          <LineIcon name="search" size={16} />
        </span>
        <input
          type="text"
          value={text}
          onChange={(event) => {
            onText(event.target.value);
          }}
          aria-label={placeholder ?? t('search')}
          placeholder={placeholder ?? t('search')}
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 max-[640px]:pr-11 text-xs font-medium text-slate-800 placeholder-slate-400 shadow-2xs transition-all focus:border-slate-800 focus:bg-white focus:ring-2 focus:ring-slate-800/20 focus:outline-none dark:border-strokedark dark:bg-boxdark dark:text-white"
        />
        {text ? (
          <button
            type="button"
            onClick={() => {
              onText('');
            }}
            className="absolute inset-y-0 right-0 flex items-center pr-3 max-[640px]:w-11 max-[640px]:justify-center max-[640px]:pr-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label={t('clearSearch')}
          >
            ✕
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs max-[640px]:flex-nowrap max-[640px]:overflow-x-auto max-[640px]:pb-1 max-[640px]:[scrollbar-width:none]">
        {TABS.map(({ key, label }) => {
          const isAlert = key === 'action_needed' && counts[key] > 0;
          const look = LOOKS[chosen === key ? 'selected' : isAlert ? 'alert' : 'plain'];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={chosen === key}
              onClick={() => {
                onTab(key);
              }}
              style={look.pill}
              className={`toolbar-tab inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 max-[640px]:min-h-11 text-xs font-semibold shadow-2xs transition-all duration-150 hover:opacity-95 ${look.className}`}
            >
              <span className="font-semibold">
                {key === 'action_needed' ? (actionLabel ?? t('actionNeeded')) : t(label)}
              </span>
              <span style={look.badge} className="tab-badge rounded-full px-1.5 py-0.2 text-[10px] font-bold">
                {counts[key]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
