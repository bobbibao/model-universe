import { Button } from '@mu/ui';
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
}

/** The days a report or a list covers. Give it the period as its key, so that it follows the address. */
export const PeriodFilter = ({ period, onChange }: IPeriodFilterProps) => {
  const [draft, setDraft] = useState(period);
  const [isChecked, setIsChecked] = useState(false);
  return (
    <form
      noValidate
      aria-label="Lọc theo thời gian"
      className="flex flex-wrap items-start gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        if (isPeriod(draft)) onChange(draft);
      }}
    >
      <DateField
        label="Từ ngày"
        className="w-44"
        value={draft.from}
        error={isChecked && !isPeriod(draft) ? `Chọn từ 1 đến ${MAX_PERIOD_DAYS} ngày.` : undefined}
        onValueChange={(from) => {
          setDraft((current) => ({ ...current, from }));
        }}
      />
      <DateField
        label="Đến ngày"
        className="w-44"
        value={draft.to}
        onValueChange={(to) => {
          setDraft((current) => ({ ...current, to }));
        }}
      />
      <div className="flex flex-wrap gap-2 sm:pt-7">
        <Button type="submit" variant="secondary">
          Áp dụng
        </Button>
        {PRESETS.map(({ label, of }) => (
          <Button
            key={label}
            variant="ghost"
            onClick={() => {
              onChange(of());
            }}
          >
            {label}
          </Button>
        ))}
      </div>
    </form>
  );
};
