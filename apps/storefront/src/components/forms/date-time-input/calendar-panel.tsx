import '@/styles/components/calendar.css';
import { useLocale, useTranslations } from 'next-intl';
import { type KeyboardEvent, useEffect, useId, useState } from 'react';
import { dateValue, parseDateValue } from './date-values';

const WEEK = 7;
const SHOWN_DAYS = 42;
const SLOTS = ['09:00', '12:00', '18:00', '20:00'] as const;

const monthOf = (date: Date, months = 0): Date => new Date(date.getFullYear(), date.getMonth() + months, 1);
const daysAfter = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes());
/** Days since Monday. */
const weekdayOf = (date: Date): number => (date.getDay() + WEEK - 1) % WEEK;
const isUpTo = (text: string, max: number): boolean =>
  text !== '' && Number.isInteger(Number(text)) && Number(text) >= 0 && Number(text) <= max;

const STEPS: Readonly<Record<string, (date: Date) => number>> = {
  ArrowLeft: () => -1,
  ArrowRight: () => 1,
  ArrowUp: () => -WEEK,
  ArrowDown: () => WEEK,
  Home: (date) => -weekdayOf(date),
  End: (date) => WEEK - 1 - weekdayOf(date),
};

export interface ICalendarPanelProps {
  readonly value?: string | undefined;
  readonly min?: string | undefined;
  readonly max?: string | undefined;
  readonly hasTime?: boolean;
  readonly hint?: string | undefined;
  readonly className?: string;
  readonly onConfirm: (value: string) => void;
  readonly onCancel: () => void;
}

interface IMonthHeadProps {
  readonly month: Date;
  readonly onMonth: (month: Date) => void;
  readonly minDate: Date | undefined;
  readonly maxDate: Date | undefined;
  readonly language: string;
}

const MonthHead = ({ month, onMonth, minDate, maxDate, language }: IMonthHeadProps) => {
  const t = useTranslations('calendar');
  const [yearText, setYearText] = useState(String(month.getFullYear()));
  useEffect(() => {
    setYearText(String(month.getFullYear()));
  }, [month]);
  return (
    <div className="dt-calendar-head">
      <button
        type="button"
        aria-label={t('previousMonth')}
        disabled={minDate !== undefined && month <= monthOf(minDate)}
        onClick={() => {
          onMonth(monthOf(month, -1));
        }}
      >
        ‹
      </button>
      <div className="dt-month-selectors">
        <select
          aria-label={t('month')}
          value={month.getMonth()}
          onChange={(event) => {
            onMonth(new Date(month.getFullYear(), Number(event.target.value), 1));
          }}
        >
          {Array.from({ length: 12 }, (_, index) => (
            <option key={index} value={index}>
              {new Intl.DateTimeFormat(language, { month: 'long' }).format(new Date(2026, index, 1))}
            </option>
          ))}
        </select>
        <input
          type="number"
          inputMode="numeric"
          aria-label={t('year')}
          min={minDate?.getFullYear() ?? 1}
          max={maxDate?.getFullYear() ?? 9999}
          value={yearText}
          onBlur={() => {
            setYearText(String(month.getFullYear()));
          }}
          onChange={(event) => {
            setYearText(event.target.value);
            const year = Number(event.target.value);
            if (Number.isInteger(year) && year >= 1000 && year <= 9999) onMonth(new Date(year, month.getMonth(), 1));
          }}
        />
      </div>
      <button
        type="button"
        aria-label={t('nextMonth')}
        disabled={maxDate !== undefined && month >= monthOf(maxDate)}
        onClick={() => {
          onMonth(monthOf(month, 1));
        }}
      >
        ›
      </button>
    </div>
  );
};

interface IClockProps {
  readonly hours: string;
  readonly minutes: string;
  readonly onHours: (hours: string) => void;
  readonly onMinutes: (minutes: string) => void;
}

const Clock = ({ hours, minutes, onHours, onMinutes }: IClockProps) => {
  const t = useTranslations('calendar');
  return (
    <>
      <div className="dt-calendar-time">
        <strong>
          {t('time')} <small>24h</small>
        </strong>
        <label>
          <span className="sr-only">{t('hour')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={23}
            value={hours}
            onChange={(event) => {
              onHours(event.target.value);
            }}
          />
        </label>
        <span>:</span>
        <label>
          <span className="sr-only">{t('minute')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={59}
            value={minutes}
            onChange={(event) => {
              onMinutes(event.target.value);
            }}
          />
        </label>
      </div>
      <div className="dt-calendar-slots">
        {SLOTS.map((slot) => (
          <button
            type="button"
            key={slot}
            aria-pressed={`${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}` === slot}
            onClick={() => {
              onHours(slot.slice(0, 2));
              onMinutes(slot.slice(-2));
            }}
          >
            {slot}
          </button>
        ))}
      </div>
    </>
  );
};

/** One month of days, with a time of the day when asked for; nothing is chosen before the confirmation. */
export const CalendarPanel = ({
  value,
  min,
  max,
  hasTime = false,
  hint,
  className = '',
  onConfirm,
  onCancel,
}: ICalendarPanelProps) => {
  const t = useTranslations('calendar');
  const language = useLocale() === 'en' ? 'en-GB' : 'vi-VN';
  const id = useId();
  const minDate = parseDateValue(min);
  const maxDate = parseDateValue(max);
  const [initial] = useState(() => parseDateValue(value) ?? minDate ?? new Date());
  const [day, setDay] = useState(initial);
  const [month, setMonth] = useState(() => monthOf(initial));
  const [hours, setHours] = useState(String(initial.getHours()).padStart(2, '0'));
  const [minutes, setMinutes] = useState(String(initial.getMinutes()).padStart(2, '0'));
  const now = new Date();

  const candidate = new Date(day);
  candidate.setHours(hasTime ? Number(hours) : 0, hasTime ? Number(minutes) : 0, 0, 0);
  const chosen = dateValue(candidate, hasTime);
  const isValid =
    (!hasTime || (isUpTo(hours, 23) && isUpTo(minutes, 59))) && (!min || chosen >= min) && (!max || chosen <= max);
  const isOutside = (date: Date): boolean =>
    (minDate !== undefined && dateValue(date) < dateValue(minDate)) ||
    (maxDate !== undefined && dateValue(date) > dateValue(maxDate));
  const first = daysAfter(month, -weekdayOf(month));
  const days = Array.from({ length: SHOWN_DAYS }, (_, index) => daysAfter(first, index));

  const moveFocus = (event: KeyboardEvent, date: Date): void => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = daysAfter(date, step(date));
    if (isOutside(next)) return;
    setMonth(monthOf(next));
    requestAnimationFrame(() => document.getElementById(`${id}-${dateValue(next)}`)?.focus());
  };

  return (
    <section
      className={`dt-calendar ${className}`}
      aria-label={t('label')}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
    >
      <MonthHead month={month} onMonth={setMonth} minDate={minDate} maxDate={maxDate} language={language} />
      <p className="sr-only" aria-live="polite">
        {new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }).format(month)}
      </p>
      <div className="dt-calendar-week" aria-hidden="true">
        {Array.from({ length: WEEK }, (_, index) => (
          <span key={index}>
            {new Intl.DateTimeFormat(language, { weekday: 'short' }).format(new Date(2026, 0, 5 + index))}
          </span>
        ))}
      </div>
      <div className="dt-calendar-days" role="group" aria-label={t('chooseDay')}>
        {days.map((date) => {
          const isChosen = dateValue(date) === dateValue(day);
          return (
            <button
              type="button"
              key={dateValue(date)}
              id={`${id}-${dateValue(date)}`}
              disabled={isOutside(date)}
              aria-label={new Intl.DateTimeFormat(language, { dateStyle: 'full' }).format(date)}
              aria-pressed={isChosen}
              aria-current={dateValue(date) === dateValue(now) ? 'date' : undefined}
              className={`${date.getMonth() === month.getMonth() ? '' : 'is-outside'}${isChosen ? ' is-selected' : ''}`}
              onClick={() => {
                setDay(date);
              }}
              onKeyDown={(event) => {
                moveFocus(event, date);
              }}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
      <div className="dt-calendar-shortcuts">
        <button
          type="button"
          disabled={isOutside(now)}
          onClick={() => {
            setDay(now);
            setMonth(monthOf(now));
          }}
        >
          {t('today')}
        </button>
        <span>{hasTime ? Intl.DateTimeFormat().resolvedOptions().timeZone : ''}</span>
      </div>
      {hasTime && <Clock hours={hours} minutes={minutes} onHours={setHours} onMinutes={setMinutes} />}
      <p role="status" className={`dt-calendar-note${isValid ? '' : ' is-invalid'}`}>
        {isValid ? (hint ?? t('hint')) : t('invalid')}
      </p>
      <div className="dt-calendar-footer">
        <button type="button" onClick={onCancel}>
          {t('cancel')}
        </button>
        <button
          type="button"
          className="is-primary"
          disabled={!isValid}
          onClick={() => {
            onConfirm(chosen);
          }}
        >
          {t('confirm')}
        </button>
      </div>
    </section>
  );
};
