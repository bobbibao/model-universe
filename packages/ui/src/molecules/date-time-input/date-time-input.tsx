'use client';

import { Popover as PopoverPrimitive } from 'radix-ui';
import { type ChangeEvent, type FocusEventHandler, type JSX, type Ref, useId, useState } from 'react';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { Input } from '../../atoms/input';
import { calendarMonthOf, isCalendarValue, shownCalendarValue, typedCalendarValue } from '../../lib/calendar-day';
import { cn } from '../../lib/cn';
import { formatIsoDateInTimeZone, getVietnamClockParts } from '../../lib/format-date';
import { type UiLocale } from '../../lib/format-vnd';
import { CalendarHead, CalendarMonth, type ICalendarHeadLabels } from '../calendar';

export const DATE_TIME_INPUT_MODES = ['date', 'datetime'] as const;

export type DateTimeInputMode = (typeof DATE_TIME_INPUT_MODES)[number];

export interface IDateTimeInputLabels extends ICalendarHeadLabels {
  readonly openCalendar: string;
  readonly calendarLabel: string;
  readonly chooseDay: string;
  readonly today: string;
  readonly time: string;
  readonly hours: string;
  readonly minutes: string;
  readonly apply: string;
  readonly cancel: string;
  readonly invalidValue: string;
}

const DEFAULT_LABELS_BY_LOCALE: Record<UiLocale, IDateTimeInputLabels> = {
  vi: {
    openCalendar: 'Mở lịch',
    calendarLabel: 'Lịch',
    previousMonth: 'Tháng trước',
    nextMonth: 'Tháng sau',
    previousYear: 'Năm trước',
    nextYear: 'Năm sau',
    chooseMonth: 'Chọn tháng',
    chooseDay: 'Chọn ngày',
    today: 'Hôm nay',
    time: 'Giờ',
    hours: 'Giờ',
    minutes: 'Phút',
    apply: 'Áp dụng',
    cancel: 'Hủy',
    invalidValue: 'Ngày không hợp lệ hoặc ngoài phạm vi',
  },
  en: {
    openCalendar: 'Open calendar',
    calendarLabel: 'Calendar',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    previousYear: 'Previous year',
    nextYear: 'Next year',
    chooseMonth: 'Choose month',
    chooseDay: 'Choose day',
    today: 'Today',
    time: 'Time',
    hours: 'Hours',
    minutes: 'Minutes',
    apply: 'Apply',
    cancel: 'Cancel',
    invalidValue: 'Invalid date or out of range',
  },
};

const QUICK_TIME_SLOTS = ['09:00', '12:00', '18:00', '20:00'] as const;
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));
const DAY_LENGTH = 'YYYY-MM-DD'.length;
const DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

const padTwoDigits = (value: number): string => String(value).padStart(2, '0');

export const formatDateTimeValue = (date: Date, mode: DateTimeInputMode = 'date'): string => {
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const day = `${date.getFullYear()}-${padTwoDigits(date.getMonth() + 1)}-${padTwoDigits(date.getDate())}`;
  return mode === 'datetime' ? `${day}T${padTwoDigits(date.getHours())}:${padTwoDigits(date.getMinutes())}` : day;
};

export const parseDateTimeValue = (value?: string | null): Date | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const match = DATE_TIME_PATTERN.exec(value.trim());
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 0;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;

  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  const isMatchingCalendarDate =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute;

  return isMatchingCalendarDate ? date : undefined;
};

interface ICalendarPanelProps {
  readonly value: string;
  readonly min?: string | undefined;
  readonly max?: string | undefined;
  readonly mode: DateTimeInputMode;
  readonly locale: UiLocale;
  readonly labels: IDateTimeInputLabels;
  readonly onApply: (nextValue: string) => void;
  readonly onCancel: () => void;
}

const TIME_SELECT_CLASS =
  'min-h-10 cursor-pointer rounded-control border border-mist-line bg-mist-bright px-2.5 py-1.5 text-sm font-semibold text-mist-ink tabular-nums outline-none focus-visible:border-mist-ink';

/** A day is chosen with one click. With a time, the day waits for it. */
const CalendarPanel = ({ value, min, max, mode, locale, labels, onApply, onCancel }: ICalendarPanelProps) => {
  const hasTime = mode === 'datetime';
  const idPrefix = useId();
  const now = new Date();
  const today = formatIsoDateInTimeZone(now);
  const [minDay, maxDay] = [min, max].map((limit) =>
    limit !== undefined && isCalendarValue(limit) ? limit.slice(0, DAY_LENGTH) : undefined,
  );
  const given = isCalendarValue(value) ? value : undefined;
  const [day, setDay] = useState(given?.slice(0, DAY_LENGTH) ?? (hasTime ? (minDay ?? today) : undefined));
  const [time, setTime] = useState(
    given !== undefined && given.length > DAY_LENGTH
      ? given.slice(DAY_LENGTH + 1)
      : getVietnamClockParts(now).clock.slice(0, 'HH:mm'.length),
  );
  const [month, setMonth] = useState(calendarMonthOf(day ?? minDay ?? today));
  const [enters, setEnters] = useState<'next' | 'back'>();

  const isOutside = (other: string): boolean =>
    (minDay !== undefined && other < minDay) || (maxDay !== undefined && other > maxDay);
  const candidate = `${day ?? ''}T${time}`;
  const canApply = day !== undefined && !(min && candidate < min) && !(max && candidate > max);
  const [hours = '00', minutes = '00'] = time.split(':');

  const show = (next: string): void => {
    if (next === month) return;
    setEnters(next > month ? 'next' : 'back');
    setMonth(next);
  };
  const reach = (next: string): void => {
    show(calendarMonthOf(next));
    requestAnimationFrame(() => {
      document.getElementById(`${idPrefix}-${next}`)?.focus();
    });
  };
  const pick = (next: string): void => {
    if (!hasTime) {
      onApply(next);
      return;
    }
    setDay(next);
    show(calendarMonthOf(next));
  };

  return (
    <section aria-label={labels.calendarLabel} className="w-[min(20.5rem,calc(100vw-1.5rem))] p-4 text-mist-ink">
      <CalendarHead
        month={month}
        minMonth={minDay && calendarMonthOf(minDay)}
        maxMonth={maxDay && calendarMonthOf(maxDay)}
        locale={locale}
        labels={labels}
        onMonthChange={show}
      >
        <CalendarMonth
          month={month}
          label={labels.chooseDay}
          from={day}
          min={minDay}
          max={maxDay}
          today={today}
          locale={locale}
          enters={enters}
          idPrefix={idPrefix}
          onPick={pick}
          onReach={reach}
        />
      </CalendarHead>

      {hasTime ? (
        <div className="mt-2 border-t border-mist-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">
              {labels.time} <span className="text-xs font-normal text-mist-muted">24h</span>
            </span>
            <div className="flex items-center gap-1.5">
              <select
                aria-label={labels.hours}
                value={hours}
                onChange={(event) => {
                  setTime(`${event.target.value}:${minutes}`);
                }}
                className={TIME_SELECT_CLASS}
              >
                {HOUR_OPTIONS.map((hour) => (
                  <option key={hour} value={hour}>
                    {hour}
                  </option>
                ))}
              </select>
              <span aria-hidden="true" className="text-sm font-semibold text-mist-muted">
                :
              </span>
              <select
                aria-label={labels.minutes}
                value={minutes}
                onChange={(event) => {
                  setTime(`${hours}:${event.target.value}`);
                }}
                className={TIME_SELECT_CLASS}
              >
                {MINUTE_OPTIONS.map((minute) => (
                  <option key={minute} value={minute}>
                    {minute}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
            {QUICK_TIME_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                aria-pressed={time === slot}
                onClick={() => {
                  setTime(slot);
                }}
                className={cn(
                  'min-h-9 cursor-pointer rounded-full text-xs font-semibold tabular-nums transition-colors duration-200 ease-mu focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mist-ink',
                  time === slot ? 'bg-lead text-mist' : 'bg-mist-fill text-mist-ink hover:bg-mist-deep',
                )}
              >
                {slot}
              </button>
            ))}
          </div>
          {canApply ? null : (
            <p role="status" className="mt-2.5 text-xs text-danger">
              {labels.invalidValue}
            </p>
          )}
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-end gap-2 border-t border-mist-line pt-3">
        <Button
          variant="ghost"
          size="sm"
          className="mr-auto"
          disabled={isOutside(today)}
          onClick={() => {
            pick(today);
          }}
        >
          {labels.today}
        </Button>
        {hasTime ? (
          <>
            <Button variant="ghost" size="sm" onClick={onCancel}>
              {labels.cancel}
            </Button>
            <Button
              variant="ink"
              size="sm"
              disabled={!canApply}
              onClick={() => {
                onApply(candidate);
              }}
            >
              {labels.apply}
            </Button>
          </>
        ) : null}
      </div>
    </section>
  );
};

export interface IDateTimeInputProps {
  readonly mode?: DateTimeInputMode | undefined;
  readonly value?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly onValueChange?: ((value: string) => void) | undefined;
  readonly min?: string | undefined;
  readonly max?: string | undefined;
  readonly locale?: UiLocale | undefined;
  readonly labels?: Partial<IDateTimeInputLabels> | undefined;
  readonly hasError?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly readOnly?: boolean | undefined;
  readonly required?: boolean | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly 'aria-label'?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly className?: string | undefined;
  readonly ref?: Ref<HTMLInputElement> | undefined;
  readonly onBlur?: FocusEventHandler<HTMLInputElement> | undefined;
}

export const DateTimeInput = ({
  mode = 'date',
  value,
  defaultValue = '',
  onValueChange,
  min,
  max,
  locale = 'vi',
  labels,
  hasError = false,
  disabled: isDisabled = false,
  readOnly: isReadOnly = false,
  required: isRequired,
  id,
  name,
  placeholder,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  className,
  ref,
  onBlur,
}: IDateTimeInputProps): JSX.Element => {
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  /** What is written now; after that the field shows its value. */
  const [typedText, setTypedText] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const currentValue = isControlled ? value : uncontrolledValue;
  const isInteractive = !isDisabled && !isReadOnly;
  const resolvedPlaceholder = placeholder ?? (mode === 'datetime' ? 'DD/MM/YYYY HH:mm' : 'DD/MM/YYYY');
  const resolvedLabels: IDateTimeInputLabels = { ...DEFAULT_LABELS_BY_LOCALE[locale], ...labels };

  const commitValue = (nextValue: string): void => {
    if (!isControlled) {
      setUncontrolledValue(nextValue);
    }
    onValueChange?.(nextValue);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setTypedText(event.target.value);
    commitValue(typedCalendarValue(event.target.value, mode === 'datetime'));
  };

  const handleOpenChange = (nextOpen: boolean): void => {
    if (nextOpen && !isInteractive) {
      return;
    }
    setIsOpen(nextOpen);
  };

  const handleApply = (nextValue: string): void => {
    setTypedText(null);
    commitValue(nextValue);
    setIsOpen(false);
  };

  return (
    <PopoverPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverPrimitive.Anchor asChild>
        <div className={cn('relative flex w-full items-center', className)}>
          {name === undefined ? null : <input type="hidden" name={name} value={currentValue} />}
          <Input
            ref={ref}
            id={id}
            type="text"
            autoComplete="off"
            value={typedText ?? shownCalendarValue(currentValue)}
            placeholder={resolvedPlaceholder}
            disabled={isDisabled}
            readOnly={isReadOnly}
            required={isRequired}
            hasError={hasError}
            aria-label={ariaLabel}
            aria-describedby={ariaDescribedBy}
            onChange={handleInputChange}
            onBlur={(event) => {
              setTypedText(null);
              onBlur?.(event);
            }}
            className="pr-12 tabular-nums"
          />
          <PopoverPrimitive.Trigger asChild>
            <IconButton
              aria-label={resolvedLabels.openCalendar}
              variant="ghost"
              size="md"
              disabled={!isInteractive}
              className="absolute inset-y-0 right-0 text-ink hover:text-brand dark:text-bodydark1 dark:hover:text-brand-glow"
            >
              <Icon name="calendar" size={18} />
            </IconButton>
          </PopoverPrimitive.Trigger>
        </div>
      </PopoverPrimitive.Anchor>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 origin-(--radix-popover-content-transform-origin) rounded-mist border border-mist-line bg-mist-card shadow-mu-md outline-none data-[state=closed]:animate-close data-[state=open]:animate-open"
        >
          {isOpen ? (
            <CalendarPanel
              value={currentValue}
              min={min}
              max={max}
              mode={mode}
              locale={locale}
              labels={resolvedLabels}
              onApply={handleApply}
              onCancel={() => {
                setIsOpen(false);
              }}
            />
          ) : null}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
};
