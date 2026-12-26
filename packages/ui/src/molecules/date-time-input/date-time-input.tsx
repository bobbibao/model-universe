'use client';

import { Popover as PopoverPrimitive } from 'radix-ui';
import {
  type ChangeEvent,
  type FocusEventHandler,
  type JSX,
  type KeyboardEvent,
  type Ref,
  useId,
  useState,
} from 'react';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { Input } from '../../atoms/input';
import { cn } from '../../lib/cn';
import { type UiLocale } from '../../lib/format-vnd';

export const DATE_TIME_INPUT_MODES = ['date', 'datetime'] as const;

export type DateTimeInputMode = (typeof DATE_TIME_INPUT_MODES)[number];

export interface IDateTimeInputLabels {
  readonly openCalendar: string;
  readonly calendarLabel: string;
  readonly previousMonth: string;
  readonly nextMonth: string;
  readonly month: string;
  readonly year: string;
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
    month: 'Tháng',
    year: 'Năm',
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
    month: 'Month',
    year: 'Year',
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
const TYPED_PATTERN = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[\sT]+(\d{1,2}):(\d{2}))?$/;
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

/** `25/12/2026` or `25/12/2026 14:35`, as people here write it. What is no date stays as it is. */
const shownValueOf = (value: string): string => {
  const [, year, month, day, hour, minute] = DATE_TIME_PATTERN.exec(value) ?? [];
  if (year === undefined || parseDateTimeValue(value) === undefined) return value;
  return `${day}/${month}/${year}${hour === undefined ? '' : ` ${hour}:${minute}`}`;
};

/** The value behind a typed text. What is no date yet stays as it is, so that the form can refuse it. */
const valueOfTyped = (text: string, mode: DateTimeInputMode): string => {
  const [, day = '', month = '', year = '', hour, minute] = TYPED_PATTERN.exec(text.trim()) ?? [];
  if (year === '' || (hour === undefined) === (mode === 'datetime')) return text;
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const value = hour === undefined ? date : `${date}T${hour.padStart(2, '0')}:${minute}`;
  return parseDateTimeValue(value) === undefined ? text : value;
};

const toIntlLocale = (locale: UiLocale): string => (locale === 'en' ? 'en-GB' : 'vi-VN');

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

const CalendarPanel = ({
  value,
  min,
  max,
  mode,
  locale,
  labels,
  onApply,
  onCancel,
}: ICalendarPanelProps): JSX.Element => {
  const isDateTimeMode = mode === 'datetime';
  const intlLocale = toIntlLocale(locale);
  const gridIdPrefix = useId();
  const minDate = parseDateTimeValue(min);
  const maxDate = parseDateTimeValue(max);
  const initialDate = parseDateTimeValue(value) ?? minDate ?? new Date();

  const [selectedDay, setSelectedDay] = useState<Date>(
    () => new Date(initialDate.getFullYear(), initialDate.getMonth(), initialDate.getDate()),
  );
  const [visibleMonth, setVisibleMonth] = useState<Date>(
    () => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1),
  );
  const [yearText, setYearText] = useState<string>(() => String(initialDate.getFullYear()));
  const [selectedHours, setSelectedHours] = useState<string>(() => padTwoDigits(initialDate.getHours()));
  const [selectedMinutes, setSelectedMinutes] = useState<string>(() => padTwoDigits(initialDate.getMinutes()));

  const now = new Date();
  const todayKey = formatDateTimeValue(now, 'date');
  const selectedDayKey = formatDateTimeValue(selectedDay, 'date');
  const minDayKey = minDate !== undefined ? formatDateTimeValue(minDate, 'date') : undefined;
  const maxDayKey = maxDate !== undefined ? formatDateTimeValue(maxDate, 'date') : undefined;

  const candidateDate = new Date(
    selectedDay.getFullYear(),
    selectedDay.getMonth(),
    selectedDay.getDate(),
    isDateTimeMode ? Number(selectedHours) : 0,
    isDateTimeMode ? Number(selectedMinutes) : 0,
    0,
    0,
  );
  const candidateValue = formatDateTimeValue(candidateDate, mode);
  const isAboveMin = min === undefined || min === '' || candidateValue >= min;
  const isBelowMax = max === undefined || max === '' || candidateValue <= max;
  const canApply = candidateValue !== '' && isAboveMin && isBelowMax;

  const isDayOutOfRange = (date: Date): boolean => {
    const dayKey = formatDateTimeValue(date, 'date');
    const isBeforeMin = minDayKey !== undefined && dayKey < minDayKey;
    const isAfterMax = maxDayKey !== undefined && dayKey > maxDayKey;
    return isBeforeMin || isAfterMax;
  };

  const canGoPreviousMonth =
    minDate === undefined || visibleMonth > new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  const canGoNextMonth = maxDate === undefined || visibleMonth < new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);

  const navigateMonth = (delta: number): void => {
    const nextMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + delta, 1);
    setVisibleMonth(nextMonth);
    setYearText(String(nextMonth.getFullYear()));
  };

  const gridStart = new Date(visibleMonth);
  gridStart.setDate(1 - ((gridStart.getDay() + 6) % 7));
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(gridStart);
    day.setDate(gridStart.getDate() + index);
    return day;
  });

  const formatDayAriaLabel = (date: Date): string =>
    new Intl.DateTimeFormat(intlLocale, { dateStyle: 'full' }).format(date);

  const focusDay = (date: Date): void => {
    if (isDayOutOfRange(date)) {
      return;
    }
    const nextMonth = new Date(date.getFullYear(), date.getMonth(), 1);
    setVisibleMonth(nextMonth);
    setYearText(String(nextMonth.getFullYear()));
    const targetId = `${gridIdPrefix}-${formatDateTimeValue(date, 'date')}`;
    requestAnimationFrame(() => {
      document.getElementById(targetId)?.focus();
    });
  };

  const handleDayKeyDown = (event: KeyboardEvent<HTMLButtonElement>, date: Date): void => {
    const weekdayOffset = (date.getDay() + 6) % 7;
    const offsetsByKey: Partial<Record<string, number>> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekdayOffset,
      End: 6 - weekdayOffset,
    };
    const dayOffset = offsetsByKey[event.key];
    if (dayOffset === undefined) {
      return;
    }
    event.preventDefault();
    const nextDate = new Date(date);
    nextDate.setDate(date.getDate() + dayOffset);
    focusDay(nextDate);
  };

  const isTodayDisabled = isDayOutOfRange(now);

  return (
    <section aria-label={labels.calendarLabel} className="w-[min(352px,calc(100vw-24px))] p-4 text-ink dark:text-white">
      <div className="mb-3 flex items-center justify-between gap-1">
        <IconButton
          aria-label={labels.previousMonth}
          variant="ghost"
          size="md"
          disabled={!canGoPreviousMonth}
          onClick={() => {
            navigateMonth(-1);
          }}
        >
          <Icon name="chevron-left" size={16} />
        </IconButton>

        <div className="flex min-w-0 items-center gap-1.5">
          <select
            aria-label={labels.month}
            value={visibleMonth.getMonth()}
            onChange={(event) => {
              const nextMonth = new Date(visibleMonth.getFullYear(), Number(event.target.value), 1);
              setVisibleMonth(nextMonth);
            }}
            className="min-h-9 max-w-36 rounded-control border border-field bg-surface px-2 py-1 text-sm font-semibold text-ink capitalize outline-none focus-visible:border-brand dark:border-form-strokedark dark:bg-form-input dark:text-white"
          >
            {Array.from({ length: 12 }, (_, monthIndex) => (
              <option key={monthIndex} value={monthIndex}>
                {new Intl.DateTimeFormat(intlLocale, { month: 'long' }).format(new Date(2026, monthIndex, 1))}
              </option>
            ))}
          </select>
          <input
            type="number"
            inputMode="numeric"
            aria-label={labels.year}
            min={minDate?.getFullYear() ?? 1000}
            max={maxDate?.getFullYear() ?? 9999}
            value={yearText}
            onBlur={() => {
              setYearText(String(visibleMonth.getFullYear()));
            }}
            onChange={(event) => {
              setYearText(event.target.value);
              const parsedYear = Number(event.target.value);
              if (Number.isInteger(parsedYear) && parsedYear >= 1000 && parsedYear <= 9999) {
                setVisibleMonth(new Date(parsedYear, visibleMonth.getMonth(), 1));
              }
            }}
            className="min-h-9 w-18 rounded-control border border-field bg-surface px-2 py-1 text-center text-sm font-semibold text-ink tabular-nums outline-none focus-visible:border-brand dark:border-form-strokedark dark:bg-form-input dark:text-white"
          />
        </div>

        <IconButton
          aria-label={labels.nextMonth}
          variant="ghost"
          size="md"
          disabled={!canGoNextMonth}
          onClick={() => {
            navigateMonth(1);
          }}
        >
          <Icon name="chevron-right" size={16} />
        </IconButton>
      </div>

      <p className="sr-only" aria-live="polite">
        {new Intl.DateTimeFormat(intlLocale, { month: 'long', year: 'numeric' }).format(visibleMonth)}
      </p>

      <div
        className="mb-1.5 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted dark:text-bodydark"
        aria-hidden="true"
      >
        {Array.from({ length: 7 }, (_, weekdayIndex) => (
          <span key={weekdayIndex}>
            {new Intl.DateTimeFormat(intlLocale, { weekday: 'short' }).format(new Date(2026, 0, 5 + weekdayIndex))}
          </span>
        ))}
      </div>

      <div role="group" aria-label={labels.chooseDay} className="grid grid-cols-7 gap-1 text-center">
        {calendarDays.map((date) => {
          const dayKey = formatDateTimeValue(date, 'date');
          const isOutside = date.getMonth() !== visibleMonth.getMonth();
          const isSelected = dayKey === selectedDayKey;
          const isToday = dayKey === todayKey;
          const isDayDisabled = isDayOutOfRange(date);

          return (
            <button
              key={dayKey}
              id={`${gridIdPrefix}-${dayKey}`}
              type="button"
              disabled={isDayDisabled}
              aria-label={formatDayAriaLabel(date)}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => {
                setSelectedDay(date);
                if (isOutside) {
                  const nextMonth = new Date(date.getFullYear(), date.getMonth(), 1);
                  setVisibleMonth(nextMonth);
                  setYearText(String(nextMonth.getFullYear()));
                }
              }}
              onKeyDown={(event) => {
                handleDayKeyDown(event, date);
              }}
              className={cn(
                'relative flex min-h-9 items-center justify-center rounded-control text-xs font-semibold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-30',
                isSelected
                  ? 'bg-brand text-brand-ink shadow-mu-sm'
                  : 'text-ink hover:bg-fill dark:text-white dark:hover:bg-meta-4',
                isOutside && !isSelected && 'opacity-50',
              )}
            >
              {date.getDate()}
              {isToday ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute bottom-1 h-1 w-1 rounded-full',
                    isSelected ? 'bg-brand-ink' : 'bg-brand dark:bg-brand-glow',
                  )}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={isTodayDisabled}
          onClick={() => {
            const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const todayMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            setSelectedDay(todayDate);
            setVisibleMonth(todayMonth);
            setYearText(String(todayMonth.getFullYear()));
          }}
          className="min-h-9 rounded-control px-2 text-xs font-semibold text-brand transition hover:bg-brand-soft hover:text-brand-deep disabled:cursor-not-allowed disabled:opacity-40 dark:text-brand-glow dark:hover:bg-meta-4"
        >
          {labels.today}
        </button>
        {isDateTimeMode ? (
          <span className="text-xs text-muted tabular-nums dark:text-bodydark">
            {selectedDayKey} {selectedHours}:{selectedMinutes}
          </span>
        ) : null}
      </div>

      {isDateTimeMode ? (
        <div className="mt-3 border-t border-line pt-3 dark:border-form-strokedark">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink dark:text-white">
              {labels.time} <span className="font-normal text-muted dark:text-bodydark">24h</span>
            </span>
            <div className="flex items-center gap-1.5">
              <select
                aria-label={labels.hours}
                value={selectedHours}
                onChange={(event) => {
                  setSelectedHours(event.target.value);
                }}
                className="min-h-10 rounded-control border border-field bg-surface px-2.5 py-1.5 text-sm font-semibold text-ink tabular-nums outline-none focus-visible:border-brand dark:border-form-strokedark dark:bg-form-input dark:text-white"
              >
                {HOUR_OPTIONS.map((hour) => (
                  <option key={hour} value={hour}>
                    {hour}
                  </option>
                ))}
              </select>
              <span aria-hidden="true" className="text-sm font-semibold text-muted dark:text-bodydark">
                :
              </span>
              <select
                aria-label={labels.minutes}
                value={selectedMinutes}
                onChange={(event) => {
                  setSelectedMinutes(event.target.value);
                }}
                className="min-h-10 rounded-control border border-field bg-surface px-2.5 py-1.5 text-sm font-semibold text-ink tabular-nums outline-none focus-visible:border-brand dark:border-form-strokedark dark:bg-form-input dark:text-white"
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
            {QUICK_TIME_SLOTS.map((slot) => {
              const isSlotActive = `${selectedHours}:${selectedMinutes}` === slot;
              const slotParts = slot.split(':');
              const slotHour = slotParts[0] ?? '09';
              const slotMinute = slotParts[1] ?? '00';
              return (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={isSlotActive}
                  onClick={() => {
                    setSelectedHours(slotHour);
                    setSelectedMinutes(slotMinute);
                  }}
                  className={cn(
                    'min-h-9 rounded-control border px-2 text-xs font-semibold tabular-nums transition focus-visible:outline-2 focus-visible:outline-brand',
                    isSlotActive
                      ? 'border-brand bg-brand-soft text-brand-deep dark:border-brand-glow dark:bg-brand/20 dark:text-brand-glow'
                      : 'border-stroke bg-surface text-muted hover:border-line-strong dark:border-form-strokedark dark:bg-form-input dark:text-bodydark',
                  )}
                >
                  {slot}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {!canApply ? (
        <p role="status" className="mt-2.5 text-xs text-danger">
          {labels.invalidValue}
        </p>
      ) : null}

      <div className="mt-3 flex items-center justify-end gap-2 border-t border-line pt-3 dark:border-form-strokedark">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          {labels.cancel}
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={!canApply}
          onClick={() => {
            onApply(candidateValue);
          }}
        >
          {labels.apply}
        </Button>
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
  const baseLabels = DEFAULT_LABELS_BY_LOCALE[locale];
  const resolvedLabels: IDateTimeInputLabels = {
    openCalendar: labels?.openCalendar ?? baseLabels.openCalendar,
    calendarLabel: labels?.calendarLabel ?? baseLabels.calendarLabel,
    previousMonth: labels?.previousMonth ?? baseLabels.previousMonth,
    nextMonth: labels?.nextMonth ?? baseLabels.nextMonth,
    month: labels?.month ?? baseLabels.month,
    year: labels?.year ?? baseLabels.year,
    chooseDay: labels?.chooseDay ?? baseLabels.chooseDay,
    today: labels?.today ?? baseLabels.today,
    time: labels?.time ?? baseLabels.time,
    hours: labels?.hours ?? baseLabels.hours,
    minutes: labels?.minutes ?? baseLabels.minutes,
    apply: labels?.apply ?? baseLabels.apply,
    cancel: labels?.cancel ?? baseLabels.cancel,
    invalidValue: labels?.invalidValue ?? baseLabels.invalidValue,
  };

  const commitValue = (nextValue: string): void => {
    if (!isControlled) {
      setUncontrolledValue(nextValue);
    }
    onValueChange?.(nextValue);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setTypedText(event.target.value);
    commitValue(valueOfTyped(event.target.value, mode));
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
            value={typedText ?? shownValueOf(currentValue)}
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
          className="z-50 rounded-card border border-line bg-surface shadow-mu-md outline-none dark:border-form-strokedark dark:bg-boxdark"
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
