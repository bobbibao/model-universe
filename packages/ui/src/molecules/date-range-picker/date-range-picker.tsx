'use client';

import { useId, useState } from 'react';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { useSlidingMark } from '../../hooks/use-sliding-mark';
import {
  addCalendarMonths,
  calendarMonthOf,
  countCalendarDays,
  isCalendarValue,
  shownCalendarValue,
  typedCalendarValue,
} from '../../lib/calendar-day';
import { cn } from '../../lib/cn';
import { formatIsoDateInTimeZone } from '../../lib/format-date';
import { CalendarHead, CalendarMonth } from '../calendar';
import { Popover } from '../popover';

/** Whole days, `YYYY-MM-DD`, both included. */
export interface IDateRange {
  readonly from: string;
  readonly to: string;
}

export interface IDateRangePreset extends IDateRange {
  readonly label: string;
}

export interface IDateRangePickerProps {
  /** What the period is for; also the name of the button. */
  readonly label: string;
  readonly value: IDateRange;
  readonly onChange: (range: IDateRange) => void;
  /** One click each: they need no calendar and no second button. */
  readonly presets: readonly IDateRangePreset[];
  /** Why a period can't be used, in words; nothing when it can. */
  readonly problemOf?: ((range: IDateRange) => string | undefined) | undefined;
  readonly align?: 'start' | 'end' | undefined;
  readonly className?: string | undefined;
}

/** "Tháng trước" is also a period beside the calendar, so its arrows have words of their own. */
const HEAD_LABELS = {
  previousMonth: 'Xem tháng trước',
  nextMonth: 'Xem tháng sau',
  previousYear: 'Năm trước',
  nextYear: 'Năm sau',
  chooseMonth: 'Chọn tháng',
};
const OWN_PERIOD = 'Tùy chọn';

const isPhone = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 639px)').matches;

const isSame = (one: IDateRange, other: IDateRange): boolean => one.from === other.from && one.to === other.to;

/** `01/01 – 31/01/2027`: the year of the first day only where it is another one. */
const shownRange = ({ from, to }: IDateRange): string => {
  const [start, end] = [shownCalendarValue(from), shownCalendarValue(to)];
  if (from === to) return end;
  return `${from.slice(0, 4) === to.slice(0, 4) ? start.slice(0, 'DD/MM'.length) : start} – ${end}`;
};

interface IPanelProps extends Omit<IDateRangePickerProps, 'align' | 'className'> {
  readonly onClose: () => void;
}

const Panel = ({ label, value, onChange, presets, problemOf, onClose }: IPanelProps) => {
  const idPrefix = useId();
  const today = formatIsoDateInTimeZone(new Date());
  const [draft, setDraft] = useState<IDateRange>(value);
  /** The first day of a period whose last day is still open. */
  const [start, setStart] = useState<string>();
  const [pointed, setPointed] = useState<string>();
  const [typed, setTyped] = useState<{ readonly end: 'from' | 'to'; readonly text: string }>();
  const [isChecked, setIsChecked] = useState(false);
  // Two months, and one on a phone. The last day is the one people look for, so its month stands on the right.
  const [besideCount] = useState(() => (isPhone() ? 0 : 1));
  const [month, setMonth] = useState(() => addCalendarMonths(calendarMonthOf(value.to), -besideCount));
  const lastMonth = addCalendarMonths(month, besideCount);
  const [enters, setEnters] = useState<'next' | 'back'>();
  const pressed = presets.filter((preset) => isSame(preset, value));
  const { area, mark } = useSlidingMark<HTMLDivElement>(pressed[0]?.label ?? '');

  const show = (next: string): void => {
    if (next === month) return;
    setEnters(next > month ? 'next' : 'back');
    setMonth(next);
  };
  const reach = (day: string): void => {
    const other = calendarMonthOf(day);
    if (other < month) show(other);
    else if (other > lastMonth) show(addCalendarMonths(other, -besideCount));
    requestAnimationFrame(() => {
      document.getElementById(`${idPrefix}-${day}`)?.focus();
    });
  };
  const rangeOf = (one: string, other: string): IDateRange =>
    one <= other ? { from: one, to: other } : { from: other, to: one };
  const pick = (day: string): void => {
    setIsChecked(false);
    if (start === undefined) {
      setStart(day);
      setDraft({ from: day, to: day });
      return;
    }
    setDraft(rangeOf(start, day));
    setStart(undefined);
  };
  const type = (end: 'from' | 'to', text: string): void => {
    setTyped({ end, text });
    setStart(undefined);
    setIsChecked(false);
    const day = typedCalendarValue(text, false);
    setDraft((current) => ({ ...current, [end]: day }));
    if (isCalendarValue(day)) show(addCalendarMonths(calendarMonthOf(day), end === 'from' ? 0 : -besideCount));
  };

  const shown = start === undefined ? draft : rangeOf(start, pointed ?? start);
  const problem = problemOf?.(draft);
  const isWhole = isCalendarValue(draft.from) && isCalendarValue(draft.to) && draft.from <= draft.to;
  const field = (end: 'from' | 'to', name: string) => (
    <label
      className={cn(
        'flex min-w-0 flex-1 flex-col rounded-control border bg-mist-bright px-3.5 py-1.5 transition-colors focus-within:border-mist-ink',
        (end === 'from' ? start === undefined : start !== undefined) ? 'border-mist-line' : 'border-mist-haze',
        isChecked && problem && 'border-danger',
      )}
    >
      <span className="text-xs text-mist-muted">{name}</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/YYYY"
        className="w-full bg-transparent text-sm font-semibold text-mist-ink tabular-nums outline-none"
        value={typed?.end === end ? typed.text : shownCalendarValue(shown[end])}
        aria-invalid={isChecked && problem ? true : undefined}
        onChange={(event) => {
          type(end, event.target.value);
        }}
        onBlur={() => {
          setTyped(undefined);
        }}
      />
    </label>
  );

  return (
    <form
      noValidate
      className="flex max-h-[min(40rem,calc(100dvh-5rem))] flex-col overflow-y-auto sm:flex-row"
      onSubmit={(event) => {
        event.preventDefault();
        // The button stands in a page that may be a form of its own.
        event.stopPropagation();
        setIsChecked(true);
        if (problem) return;
        onChange(draft);
        onClose();
      }}
    >
      <div
        ref={area}
        role="group"
        aria-label={label}
        className="relative flex shrink-0 flex-wrap content-start gap-1 border-b border-mist-line p-3 sm:w-40 sm:flex-col sm:flex-nowrap sm:border-r sm:border-b-0"
      >
        <span ref={mark} aria-hidden="true" className="absolute rounded-full bg-lead opacity-0" />
        {presets.map((preset, index) => {
          const isPressed = isSame(preset, value);
          const isMarked = preset === pressed[0];
          return (
            <button
              key={preset.label}
              type="button"
              aria-pressed={isPressed}
              data-marked={isMarked}
              style={{ animationDelay: `${60 + index * 28}ms` }}
              className={cn(
                'relative min-h-10 animate-arrive-row cursor-pointer rounded-full px-3.5 text-left text-sm font-medium transition-colors duration-200 ease-mu focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mist-ink',
                isMarked ? 'text-mist' : 'text-mist-ink hover:bg-mist-fill',
                isPressed && !isMarked && 'bg-mist-deep',
              )}
              onClick={() => {
                onChange({ from: preset.from, to: preset.to });
                onClose();
              }}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4">
        <div className="flex items-center gap-2">
          {field('from', 'Từ ngày')}
          <Icon name="arrow" size={16} className="shrink-0 text-mist-muted" />
          {field('to', 'Đến ngày')}
        </div>
        <CalendarHead
          month={month}
          besideMonth={besideCount > 0 ? lastMonth : undefined}
          locale="vi"
          labels={HEAD_LABELS}
          onMonthChange={show}
        >
          <div
            className="flex gap-6"
            onPointerLeave={() => {
              setPointed(undefined);
            }}
          >
            {(besideCount > 0 ? [month, lastMonth] : [month]).map((each, index) => (
              <CalendarMonth
                key={index}
                month={each}
                label={`Chọn ngày, tháng ${Number(each.slice(-2))}`}
                from={isWhole || start !== undefined ? shown.from : undefined}
                to={isWhole || start !== undefined ? shown.to : undefined}
                isPreview={start !== undefined}
                today={today}
                locale="vi"
                enters={enters}
                idPrefix={idPrefix}
                onPick={pick}
                onPoint={setPointed}
                onReach={reach}
              />
            ))}
          </div>
        </CalendarHead>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-mist-line pt-3">
          <p role="status" className={cn('text-sm', isChecked && problem ? 'text-danger' : 'text-mist-muted')}>
            {isChecked && problem
              ? problem
              : start !== undefined
                ? 'Chọn ngày cuối'
                : isWhole
                  ? `${countCalendarDays(draft.from, draft.to)} ngày`
                  : ''}
          </p>
          <div className="ml-auto flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" variant="ink" size="sm" disabled={isSame(draft, value)}>
              Áp dụng
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
};

/**
 * One button for a period. It says which one is shown; behind it stand the usual periods, one click each, and a
 * calendar of two months for any other.
 */
export const DateRangePicker = ({
  label,
  value,
  onChange,
  presets,
  problemOf,
  align = 'start',
  className,
}: IDateRangePickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const name = presets.find((preset) => isSame(preset, value))?.label ?? OWN_PERIOD;
  const range = shownRange(value);
  return (
    <Popover
      label={label}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      align={align}
      className="w-[min(46rem,calc(100vw-1.5rem))]"
      trigger={
        <button
          type="button"
          aria-label={`${label}: ${name}, ${range}`}
          className={cn(
            'group/range inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2.5 rounded-button border border-mist-line bg-mist-card py-1 pr-3.5 pl-1.5 text-sm text-mist-ink transition-[background-color,border-color,scale] duration-200 ease-mu hover:border-mist-haze focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink active:scale-[0.985] data-[state=open]:border-mist-ink',
            className,
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-mist-deep">
            <Icon name="calendar" size={16} />
          </span>
          <span key={`${value.from} ${value.to}`} className="flex min-w-0 animate-word items-baseline gap-2">
            <span className="font-semibold whitespace-nowrap">{name}</span>{' '}
            <span className="truncate text-mist-muted tabular-nums">{range}</span>
          </span>
          <Icon
            name="chevron-down"
            size={14}
            className="shrink-0 opacity-60 transition-transform duration-300 ease-mu group-data-[state=open]/range:rotate-180"
          />
        </button>
      }
    >
      <Panel
        label={label}
        value={value}
        onChange={onChange}
        presets={presets}
        problemOf={problemOf}
        onClose={() => {
          setIsOpen(false);
        }}
      />
    </Popover>
  );
};
