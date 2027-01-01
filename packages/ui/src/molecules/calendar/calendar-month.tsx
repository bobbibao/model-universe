'use client';

import type { KeyboardEvent } from 'react';
import {
  addCalendarDays,
  calendarDayName,
  calendarWeekdayNames,
  calendarWeekdayOf,
  daysOfCalendarMonth,
} from '../../lib/calendar-day';
import { cn } from '../../lib/cn';
import type { UiLocale } from '../../lib/format-vnd';

interface ICalendarMonthProps {
  readonly month: string;
  /** The name of the group of days, for screen readers. */
  readonly label: string;
  /** The chosen days: one, or the ends of a period with a band between them. */
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  /** The band only shows what a click here would choose. */
  readonly isPreview?: boolean | undefined;
  readonly min?: string | undefined;
  readonly max?: string | undefined;
  readonly today: string;
  readonly locale: UiLocale;
  /** Where the days slide in from: the side the next or the previous month lies on. */
  readonly enters?: 'next' | 'back' | undefined;
  /** The start of the `id` of each day, which ends with the day itself. */
  readonly idPrefix: string;
  readonly onPick: (day: string) => void;
  readonly onPoint?: ((day: string) => void) | undefined;
  /** The arrow keys lead to this day, perhaps of another month. */
  readonly onReach: (day: string) => void;
}

const LAST_WEEKDAY = 6;

export const CalendarMonth = ({
  month,
  label,
  from,
  to = from,
  isPreview = false,
  min,
  max,
  today,
  locale,
  enters,
  idPrefix,
  onPick,
  onPoint,
  onReach,
}: ICalendarMonthProps) => {
  const days = daysOfCalendarMonth(month);
  const isOutside = (day: string): boolean => (min !== undefined && day < min) || (max !== undefined && day > max);

  const walk = (event: KeyboardEvent<HTMLButtonElement>, day: string): void => {
    const weekday = calendarWeekdayOf(day);
    const steps: Partial<Record<string, number>> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekday,
      End: LAST_WEEKDAY - weekday,
    };
    const count = steps[event.key];
    if (count === undefined) return;
    event.preventDefault();
    const next = addCalendarDays(day, count);
    if (!isOutside(next)) onReach(next);
  };

  return (
    <div className="min-w-0 flex-1">
      <div aria-hidden="true" className="grid grid-cols-7 pb-1.5 text-center text-xs font-medium text-mist-muted">
        {calendarWeekdayNames(locale).map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      {/* Six weeks high, so that the panel keeps its height from month to month. */}
      <div className="h-60 overflow-x-clip [overflow-clip-margin:4px]">
        <div
          key={month}
          role="group"
          aria-label={label}
          className={cn(
            'grid auto-rows-[2.5rem] grid-cols-7',
            enters === 'next' && 'animate-month-next',
            enters === 'back' && 'animate-month-back',
          )}
        >
          {days.map((day, index) => {
            const isStart = day === from;
            const isEnd = day === to;
            const isChosen = isStart || isEnd;
            const isBetween = from !== undefined && to !== undefined && day > from && day < to;
            const hasBand = from !== undefined && to !== undefined && from !== to && (isBetween || isChosen);
            const weekday = calendarWeekdayOf(day);
            return (
              <div
                key={day}
                style={index === 0 ? { gridColumnStart: weekday + 1 } : undefined}
                className="relative flex items-center justify-center"
              >
                {hasBand ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute inset-y-1 animate-appear',
                      isPreview ? 'bg-mist-fill' : 'bg-mist-deep',
                      isStart ? 'left-1/2' : 'left-0',
                      isEnd ? 'right-1/2' : 'right-0',
                      (weekday === 0 || index === 0) && 'rounded-l-full',
                      (weekday === LAST_WEEKDAY || index === days.length - 1) && 'rounded-r-full',
                    )}
                  />
                ) : null}
                <button
                  id={`${idPrefix}-${day}`}
                  type="button"
                  disabled={isOutside(day)}
                  aria-label={calendarDayName(day, locale)}
                  aria-pressed={isChosen}
                  aria-current={day === today ? 'date' : undefined}
                  onClick={() => {
                    onPick(day);
                  }}
                  onKeyDown={(event) => {
                    walk(event, day);
                  }}
                  onPointerEnter={() => {
                    onPoint?.(day);
                  }}
                  onFocus={() => {
                    onPoint?.(day);
                  }}
                  className={cn(
                    'relative flex size-9 cursor-pointer items-center justify-center rounded-full text-[0.8125rem] font-medium tabular-nums transition-[background-color,color,scale] duration-200 ease-mu focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mist-ink active:scale-90 disabled:cursor-not-allowed disabled:opacity-30',
                    isChosen ? 'bg-lead text-mist' : 'text-mist-ink hover:bg-mist-haze/45',
                  )}
                >
                  {Number(day.slice(-2))}
                  {day === today ? (
                    <span
                      aria-hidden="true"
                      className={cn('absolute bottom-1 size-1 rounded-full', isChosen ? 'bg-mist' : 'bg-mist-steel')}
                    />
                  ) : null}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
