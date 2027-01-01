import { Button, cn, PillChoice } from '@mu/ui';
import { useState } from 'react';
import {
  type IPeriod,
  isPeriod,
  lastDays,
  lastMonth,
  MAX_PERIOD_DAYS,
  thisMonth,
  thisYear,
  yesterday,
} from '../../lib/dates/period';
import { DateField } from '../forms/fields';

const PRESETS = [
  { label: 'Hôm nay', of: () => lastDays(1) },
  { label: 'Hôm qua', of: () => yesterday() },
  { label: '7 ngày', of: () => lastDays(7) },
  { label: '30 ngày', of: () => lastDays(30) },
  { label: '90 ngày', of: () => lastDays(90) },
  { label: 'Tháng này', of: () => thisMonth() },
  { label: 'Tháng trước', of: () => lastMonth() },
  { label: 'Năm nay', of: () => thisYear() },
] as const;

interface IPeriodFilterProps {
  readonly period: IPeriod;
  readonly onChange: (period: IPeriod) => void;
  /** `mist`: the soft pills of the pages in the new look, with the dates at the end of the row. */
  readonly look?: 'paper' | 'mist';
}

const isSame = (one: IPeriod, other: IPeriod): boolean => one.from === other.from && one.to === other.to;

/**
 * The days a report or a list covers, in one row. The button of the shown period is the pressed one, also when the
 * address or the dates said it. The dates follow the address, and the button somebody pressed keeps the focus.
 */
export const PeriodFilter = ({ period, onChange, look = 'paper' }: IPeriodFilterProps) => {
  const [draft, setDraft] = useState(period);
  const [isChecked, setIsChecked] = useState(false);
  const [followed, setFollowed] = useState(period);
  if (!isSame(followed, period)) {
    setFollowed(period);
    setDraft(period);
    setIsChecked(false);
  }
  const isMist = look === 'mist';
  const dateClass = cn(
    'w-38 gap-0 [&>label]:sr-only',
    isMist &&
      '[&_input]:rounded-full [&_input]:border-mist-line [&_input]:bg-mist-card [&_input]:text-mist-ink dark:[&_input]:border-mist-line dark:[&_input]:bg-mist-card',
  );
  return (
    <form
      noValidate
      aria-label="Lọc theo thời gian"
      className={cn('flex flex-wrap items-start gap-x-3 gap-y-2', isMist && 'justify-between')}
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        if (isPeriod(draft)) onChange(draft);
      }}
    >
      {isMist ? (
        <PillChoice
          label="Khoảng thời gian"
          options={PRESETS.map(({ label, of }) => ({ value: label, label, isPressed: isSame(of(), period) }))}
          onPick={(picked) => {
            const preset = PRESETS.find(({ label }) => label === picked);
            if (preset) onChange(preset.of());
          }}
        />
      ) : (
        <div role="group" aria-label="Khoảng thời gian" className="flex flex-wrap gap-1">
          {PRESETS.map(({ label, of }) => {
            const isShown = isSame(of(), period);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={isShown}
                className={cn(
                  'inline-flex min-h-11 cursor-pointer items-center rounded-full border px-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                  isShown
                    ? 'border-navy-900 bg-navy-900 text-white dark:border-white dark:bg-white dark:text-navy-950'
                    : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink dark:border-strokedark dark:bg-transparent dark:text-bodydark dark:hover:text-white',
                )}
                onClick={() => {
                  onChange(of());
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <DateField
          label="Từ ngày"
          className={dateClass}
          value={draft.from}
          error={isChecked && !isPeriod(draft) ? `Chọn từ 1 đến ${MAX_PERIOD_DAYS} ngày.` : undefined}
          onValueChange={(from) => {
            setDraft((current) => ({ ...current, from }));
          }}
        />
        <DateField
          label="Đến ngày"
          className={dateClass}
          value={draft.to}
          onValueChange={(to) => {
            setDraft((current) => ({ ...current, to }));
          }}
        />
        <Button
          type="submit"
          variant={isMist ? 'mist' : 'secondary'}
          className={isMist ? 'bg-mist-deep' : undefined}
          disabled={isSame(draft, period)}
        >
          Áp dụng
        </Button>
      </div>
    </form>
  );
};
