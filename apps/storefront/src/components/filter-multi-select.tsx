'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

const MAX_CHOSEN = 50;
const SCREEN_EDGE = 8;

/** How far to move a menu that runs past the edge of a narrow screen. */
const shiftInside = ({ left, right }: DOMRect): number => {
  if (right > innerWidth - SCREEN_EDGE) return Math.max(innerWidth - SCREEN_EDGE - right, SCREEN_EDGE - left);
  return left < SCREEN_EDGE ? SCREEN_EDGE - left : 0;
};

export interface IFilterMultiSelectProps {
  readonly label: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly values: readonly string[];
  readonly onChange: (values: readonly string[]) => void;
  readonly placeholder?: string | undefined;
  readonly clearLabel?: string | undefined;
  /** The options push the page down instead of covering it. */
  readonly isInline?: boolean;
}

/** Several choices of a list, which stays open while somebody chooses. */
export const FilterMultiSelect = ({
  label,
  options,
  values,
  onChange,
  placeholder,
  clearLabel,
  isInline = false,
}: IFilterMultiSelectProps) => {
  const t = useTranslations('catalog');
  const common = useTranslations('common');
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const isFloating = isOpen && !isInline;

  useLayoutEffect(() => {
    const element = menu.current;
    if (!isFloating || !element) return undefined;
    const fit = (): void => {
      element.style.translate = '';
      const shift = shiftInside(element.getBoundingClientRect());
      if (shift !== 0) element.style.translate = `${String(Math.round(shift))}px 0`;
    };
    fit();
    addEventListener('resize', fit);
    return () => {
      removeEventListener('resize', fit);
    };
  }, [isFloating]);

  useEffect(() => {
    if (!isFloating) return undefined;
    const closeOutside = ({ target }: PointerEvent): void => {
      if (target instanceof Node && !root.current?.contains(target)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [isFloating]);

  const labelOf = (value: string): string => options.find((option) => option.value === value)?.label ?? value;
  const chosen = values.map(labelOf).join(', ');
  const unlisted = values.filter((value) => !options.some((option) => option.value === value));

  return (
    <div
      className={`filter-multi${isInline ? ' is-inline' : ''}`}
      ref={root}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        setIsOpen(false);
        trigger.current?.focus();
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        // A button that gets disabled loses the focus to nothing, which is no reason to close.
        if (!isInline && relatedTarget && !currentTarget.contains(relatedTarget)) setIsOpen(false);
      }}
    >
      <span className="mu-field" id={`${id}-label`}>
        {label}
      </span>
      <button
        type="button"
        ref={trigger}
        className="filter-multi-trigger"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-expanded={isOpen}
        aria-controls={`${id}-options`}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        <span id={`${id}-value`} title={chosen}>
          {chosen || (placeholder ?? t('all'))}
        </span>
        {values.length > 0 && <b aria-hidden="true">{values.length}</b>}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
          <path d="m4 6 4 4 4-4" strokeWidth="1.8" />
        </svg>
      </button>
      {isOpen && (
        <div ref={menu} className="filter-multi-menu" id={`${id}-options`} role="group" aria-labelledby={`${id}-label`}>
          <div className="filter-multi-options">
            {[...options, ...unlisted.map((value) => ({ value, label: value }))].map(({ value, label: text }) => {
              const isChosen = values.includes(value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isChosen}
                  disabled={values.length >= MAX_CHOSEN && !isChosen}
                  onClick={() => {
                    onChange(isChosen ? values.filter((other) => other !== value) : [...values, value]);
                  }}
                >
                  <span>{text}</span>
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
                    <path d="m4 10 4 4 8-8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              );
            })}
          </div>
          <div className="filter-multi-footer">
            <button
              type="button"
              disabled={values.length === 0}
              onClick={() => {
                onChange([]);
              }}
            >
              {clearLabel ?? t('all')}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                trigger.current?.focus();
              }}
            >
              {common('close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
