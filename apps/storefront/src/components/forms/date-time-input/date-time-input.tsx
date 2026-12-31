import { useTranslations } from 'next-intl';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { CalendarPanel } from './calendar-panel';
import { parseDateValue } from './date-values';

const EDGE_PX = 12;
const GAP_PX = 8;

export interface IDateTimeInputProps {
  readonly value: string;
  readonly onValue: (value: string) => void;
  readonly hasTime?: boolean;
  readonly name?: string;
  readonly min?: string | undefined;
  readonly max?: string | undefined;
  readonly required?: boolean;
  readonly disabled?: boolean;
}

/** A day, or a day and its time, typed or chosen in a calendar that opens over the page. */
export const DateTimeInput = ({
  value,
  onValue,
  hasTime = false,
  name,
  min,
  max,
  required = false,
  disabled = false,
}: IDateTimeInputProps) => {
  const t = useTranslations('calendar');
  const id = useId();
  const panelId = useId();
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ left: EDGE_PX, top: EDGE_PX });

  useEffect(() => {
    const isWrong =
      value !== '' &&
      (!parseDateValue(value) || (min !== undefined && value < min) || (max !== undefined && value > max));
    input.current?.setCustomValidity(isWrong ? t('invalid') : '');
  }, [value, min, max, t]);

  // Below the field, else above it, else where the whole calendar fits. Focus enters the calendar and returns on close.
  useLayoutEffect(() => {
    if (!isOpen || !popup.current || !input.current) return undefined;
    const panel = popup.current;
    const before = document.activeElement === input.current ? input.current : trigger.current;
    panel.showPopover();
    const { width, height } = panel.getBoundingClientRect();
    const { left, top, bottom } = input.current.getBoundingClientRect();
    const lowest = innerHeight - height - EDGE_PX;
    const above = top - height - GAP_PX;
    const beside = above >= EDGE_PX ? above : Math.max(EDGE_PX, lowest);
    setPosition({
      left: Math.max(EDGE_PX, Math.min(left, innerWidth - width - EDGE_PX)),
      top: bottom + GAP_PX <= lowest ? bottom + GAP_PX : beside,
    });
    const initial = panel.querySelector<HTMLElement>(
      'button.is-selected:not([disabled]), button:not([disabled]), select:not([disabled]), input:not([disabled])',
    );
    initial?.focus();
    return () => {
      const shouldRestore =
        document.activeElement === null ||
        document.activeElement === document.body ||
        panel.contains(document.activeElement);
      panel.hidePopover();
      if (shouldRestore && before?.isConnected) before.focus();
    };
  }, [isOpen]);

  // Before a dialog behind it hears the key and closes too.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
    };
  }, [isOpen]);

  const close = (): void => {
    setIsOpen(false);
  };

  return (
    <div className="dt-input-control">
      <input
        ref={input}
        id={id}
        name={name}
        type="text"
        className="dt-value "
        placeholder={hasTime ? 'YYYY-MM-DDTHH:mm' : 'YYYY-MM-DD'}
        value={value}
        required={required}
        disabled={disabled}
        autoComplete="off"
        onChange={(event) => {
          onValue(event.target.value);
        }}
        onInvalid={(event) => {
          event.preventDefault();
          setIsOpen(true);
        }}
      />
      <button
        ref={trigger}
        type="button"
        className="dt-open"
        aria-label={t('open')}
        aria-expanded={isOpen}
        aria-controls={panelId}
        disabled={disabled}
        onClick={() => {
          if (isOpen) close();
          else setIsOpen(true);
        }}
      >
        <LineIcon name="calendar" size={19} />
      </button>
      <div
        id={panelId}
        ref={popup}
        popover="auto"
        className="dt-popover"
        style={position}
        onToggle={(event) => {
          if (event.newState === 'closed') setIsOpen(false);
        }}
      >
        {isOpen && (
          <CalendarPanel
            value={value}
            min={min}
            max={max}
            hasTime={hasTime}
            onConfirm={(chosen) => {
              onValue(chosen);
              close();
            }}
            onCancel={close}
          />
        )}
      </div>
    </div>
  );
};
