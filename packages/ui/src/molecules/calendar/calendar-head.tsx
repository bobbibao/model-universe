'use client';

import { type ReactNode, useState } from 'react';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { addCalendarMonths, calendarMonthName, calendarMonthsOfYear } from '../../lib/calendar-day';
import { cn } from '../../lib/cn';
import type { UiLocale } from '../../lib/format-vnd';

export interface ICalendarHeadLabels {
  readonly previousMonth: string;
  readonly nextMonth: string;
  readonly previousYear: string;
  readonly nextYear: string;
  readonly chooseMonth: string;
}

interface ICalendarHeadProps {
  readonly month: string;
  /** The second month that stands beside the first, for its name. */
  readonly besideMonth?: string | undefined;
  /** The first and last month with a day to choose. */
  readonly minMonth?: string | undefined;
  readonly maxMonth?: string | undefined;
  readonly locale: UiLocale;
  readonly labels: ICalendarHeadLabels;
  readonly onMonthChange: (month: string) => void;
  /** The days, which make room for the twelve months while somebody looks for one. */
  readonly children: ReactNode;
}

const yearOf = (month: string): string => month.slice(0, 'YYYY'.length);

/** The name of the month between two arrows. The name itself opens the twelve months of a year. */
export const CalendarHead = ({
  month,
  besideMonth,
  minMonth,
  maxMonth,
  locale,
  labels,
  onMonthChange,
  children,
}: ICalendarHeadProps) => {
  const [year, setYear] = useState<string>();
  const isChoosing = year !== undefined;
  const isOutside = (other: string): boolean =>
    (minMonth !== undefined && other < minMonth) || (maxMonth !== undefined && other > maxMonth);

  const step = (count: 1 | -1): void => {
    if (isChoosing) setYear(yearOf(addCalendarMonths(`${year}-01`, count * 12)));
    else onMonthChange(addCalendarMonths(month, count));
  };
  const isStepClosed = (count: 1 | -1): boolean => {
    if (!isChoosing)
      return isOutside(
        count === 1 && besideMonth ? addCalendarMonths(besideMonth, 1) : addCalendarMonths(month, count),
      );
    const other = yearOf(addCalendarMonths(`${year}-01`, count * 12));
    return calendarMonthsOfYear(other, locale).every((choice) => isOutside(choice.month));
  };
  const arrow = (count: 1 | -1) => (
    <IconButton
      aria-label={
        isChoosing
          ? count === 1
            ? labels.nextYear
            : labels.previousYear
          : count === 1
            ? labels.nextMonth
            : labels.previousMonth
      }
      shape="circle"
      className="size-9 min-h-9 min-w-9 bg-mist-fill/70"
      disabled={isStepClosed(count)}
      onClick={() => {
        step(count);
      }}
    >
      <Icon name={count === 1 ? 'chevron-right' : 'chevron-left'} size={16} />
    </IconButton>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        {arrow(-1)}
        <button
          type="button"
          aria-label={`${labels.chooseMonth}: ${isChoosing ? year : calendarMonthName(month, locale)}`}
          aria-expanded={isChoosing}
          onClick={() => {
            setYear(isChoosing ? undefined : yearOf(month));
          }}
          className="inline-flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold text-mist-ink transition-colors hover:bg-mist-fill/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink"
        >
          <span key={isChoosing ? year : month} className="inline-block animate-word">
            {isChoosing ? year : calendarMonthName(month, locale)}
          </span>
          <Icon
            name="chevron-down"
            size={14}
            className={cn('opacity-60 transition-transform duration-300 ease-mu', isChoosing && 'rotate-180')}
          />
        </button>
        {besideMonth !== undefined && !isChoosing ? (
          <span
            key={besideMonth}
            className="flex min-h-9 flex-1 animate-word items-center justify-center text-sm font-semibold text-mist-ink"
          >
            {calendarMonthName(besideMonth, locale)}
          </span>
        ) : null}
        {arrow(1)}
      </div>
      {isChoosing ? (
        <div key={year} className="grid min-h-60 animate-appear grid-cols-3 content-center gap-1.5">
          {calendarMonthsOfYear(year, locale).map((choice) => (
            <button
              key={choice.month}
              type="button"
              disabled={isOutside(choice.month)}
              aria-pressed={choice.month === month}
              onClick={() => {
                onMonthChange(choice.month);
                setYear(undefined);
              }}
              className={cn(
                'min-h-11 cursor-pointer rounded-control text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink disabled:cursor-not-allowed disabled:opacity-35',
                choice.month === month ? 'bg-lead text-mist' : 'text-mist-ink hover:bg-mist-fill',
              )}
            >
              {choice.name}
            </button>
          ))}
        </div>
      ) : (
        children
      )}
    </div>
  );
};
