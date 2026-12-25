'use client';

import { useTranslations } from 'next-intl';
import { type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

const MAX_CHOSEN = 50;
const EDGE_PX = 8;

export interface IFilterOption {
  readonly value: string;
  readonly label: string;
}

export interface IFilterMultiSelectProps {
  readonly label: string;
  readonly options: readonly IFilterOption[];
  readonly values: readonly string[];
  readonly onChange: (values: readonly string[]) => void;
}

/** On a narrow screen the menu can run past the edge, so it is nudged back inside. */
const useFitInWindow = (menu: RefObject<HTMLDivElement | null>, isOpen: boolean): void => {
  useLayoutEffect(() => {
    const element = menu.current;
    if (!isOpen || !element) return undefined;
    const fit = (): void => {
      element.style.translate = '';
      const { left, right } = element.getBoundingClientRect();
      const tooFarRight = Math.max(innerWidth - EDGE_PX - right, EDGE_PX - left);
      const shift = right > innerWidth - EDGE_PX ? tooFarRight : Math.max(0, EDGE_PX - left);
      if (shift !== 0) element.style.translate = `${String(Math.round(shift))}px 0`;
    };
    fit();
    addEventListener('resize', fit);
    return () => {
      removeEventListener('resize', fit);
    };
  }, [menu, isOpen]);
};

/** The menu stays open after a choice, also while the list behind it changes. */
export const FilterMultiSelect = ({ label, options, values, onChange }: IFilterMultiSelectProps) => {
  const t = useTranslations('catalog');
  const tCommon = useTranslations('common');
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  useFitInWindow(menu, isOpen);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOutside = ({ target }: PointerEvent): void => {
      if (target instanceof Node && !root.current?.contains(target)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [isOpen]);

  const close = (): void => {
    setIsOpen(false);
    trigger.current?.focus();
  };
  const labelOf = (value: string): string => options.find((option) => option.value === value)?.label ?? value;
  const chosen = values.map(labelOf).join(', ');
  const unknown = values.filter((value) => !options.some((option) => option.value === value));
  const rows = [...options, ...unknown.map((value) => ({ value, label: value }))];

  return (
    <div
      className="filter-multi"
      ref={root}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        close();
      }}
      onBlur={({ relatedTarget, currentTarget }) => {
        // Clearing disables the focused button, which then leaves without a next target.
        if (relatedTarget && !currentTarget.contains(relatedTarget)) setIsOpen(false);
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
          {chosen || t('all')}
        </span>
        {values.length > 0 ? <b aria-hidden="true">{values.length}</b> : null}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
          <path d="m4 6 4 4 4-4" strokeWidth="1.8" />
        </svg>
      </button>
      {isOpen ? (
        <div ref={menu} className="filter-multi-menu" id={`${id}-options`} role="group" aria-labelledby={`${id}-label`}>
          <div className="filter-multi-options">
            {rows.map(({ value, label: text }) => {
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
              {t('all')}
            </button>
            <button type="button" onClick={close}>
              {tCommon('close')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
