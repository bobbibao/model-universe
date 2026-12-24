import { Button } from '@mu/ui';
import { useState } from 'react';
import { type IPeriod, isPeriod, lastDays, MAX_PERIOD_DAYS, thisMonth } from '../lib/period';
import { DateField } from './fields';

const PRESETS = [
  { label: 'Tháng này', of: () => thisMonth() },
  { label: '30 ngày', of: () => lastDays(30) },
  { label: '90 ngày', of: () => lastDays(90) },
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
