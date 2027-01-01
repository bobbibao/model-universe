import { DateRangePicker } from '@mu/ui';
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

const presetsOf = (now: Date) => [
  { label: 'Hôm nay', ...lastDays(1, now) },
  { label: 'Hôm qua', ...yesterday(now) },
  { label: '7 ngày', ...lastDays(7, now) },
  { label: '30 ngày', ...lastDays(30, now) },
  { label: '90 ngày', ...lastDays(90, now) },
  { label: 'Tháng này', ...thisMonth(now) },
  { label: 'Tháng trước', ...lastMonth(now) },
  { label: 'Năm nay', ...thisYear(now) },
];

interface IPeriodFilterProps {
  readonly period: IPeriod;
  readonly onChange: (period: IPeriod) => void;
  /** The side of the button its panel lines up with. */
  readonly align?: 'start' | 'end';
}

/** The days a report or a list covers, behind one button that says them, also when the address chose them. */
export const PeriodFilter = ({ period, onChange, align }: IPeriodFilterProps) => (
  <DateRangePicker
    label="Khoảng thời gian"
    value={period}
    onChange={onChange}
    presets={presetsOf(new Date())}
    problemOf={(range) => (isPeriod(range) ? undefined : `Chọn từ 1 đến ${MAX_PERIOD_DAYS} ngày.`)}
    align={align}
  />
);
