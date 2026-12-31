import { type IAddressUnit, normalizeAreaName, stripAreaPrefix } from '@mu/ui';
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { makeRoomFor } from '../utils/make-room';

const MOST_SHOWN = 80;

const fits = ({ name }: IAddressUnit, query: string): boolean =>
  stripAreaPrefix(name).includes(stripAreaPrefix(query)) || normalizeAreaName(name).includes(normalizeAreaName(query));

export interface IAreaSelectProps {
  readonly label: string;
  readonly placeholder: string;
  readonly units: readonly IAddressUnit[];
  readonly value: string | undefined;
  readonly isDisabled?: boolean;
  readonly onChange: (unit: IAddressUnit) => void;
}

/** One area out of a list, found by typing. */
export const AreaSelect = ({ label, placeholder, units, value, isDisabled = false, onChange }: IAreaSelectProps) => {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const selected = units.find(({ code }) => code === value);
  const shown = useMemo(
    () => (query ? units.filter((unit) => fits(unit, query)) : units).slice(0, MOST_SHOWN),
    [units, query],
  );
  const isListOpen = !isDisabled && isOpen && shown.length > 0;
  const resolvedIndex = shown.length > 0 ? Math.min(Math.max(activeIndex, 0), shown.length - 1) : -1;
  const activeUnit = resolvedIndex >= 0 ? shown[resolvedIndex] : undefined;
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const optionId = (code: string): string => `${id}-option-${code}`;

  const openList = (initialIndex?: number): void => {
    if (selected) setQuery('');
    setIsOpen(true);
    if (initialIndex !== undefined) {
      setActiveIndex(initialIndex);
      return;
    }
    const selectedIndex = units.slice(0, MOST_SHOWN).findIndex(({ code }) => code === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
  };

  const choose = (unit: IAddressUnit): void => {
    setQuery('');
    onChange(unit);
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOutside = ({ target }: Event): void => {
      if (target instanceof Node && !root.current?.contains(target)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('mousedown', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('mousedown', closeOutside);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isListOpen && activeUnit) {
      document.getElementById(optionId(activeUnit.code))?.scrollIntoView({ block: 'nearest' });
    }
  }, [isListOpen, activeUnit, id]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) openList();
      else if (shown.length > 0) setActiveIndex(Math.min(resolvedIndex + 1, shown.length - 1));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) openList(Math.max(Math.min(units.length, MOST_SHOWN) - 1, 0));
      else if (shown.length > 0) setActiveIndex(Math.max(resolvedIndex - 1, 0));
      return;
    }
    if (event.key === 'Home' && isListOpen) {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === 'End' && isListOpen) {
      event.preventDefault();
      setActiveIndex(shown.length - 1);
      return;
    }
    if (event.key === 'Enter' && isListOpen && activeUnit) {
      event.preventDefault();
      choose(activeUnit);
      return;
    }
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopPropagation();
      setIsOpen(false);
    }
  };

  return (
    <div
      ref={root}
      className="mu-field relative"
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) setIsOpen(false);
      }}
    >
      <label htmlFor={inputId}>{label}</label>
      <input
        id={inputId}
        value={selected && !isOpen ? selected.name : query}
        placeholder={placeholder}
        disabled={isDisabled}
        onFocus={(event) => {
          openList();
          makeRoomFor(event.currentTarget);
        }}
        onClick={() => {
          if (!isOpen) openList();
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsOpen(true);
          setActiveIndex(0);
        }}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isListOpen}
        aria-controls={listId}
        aria-activedescendant={isListOpen && activeUnit ? optionId(activeUnit.code) : undefined}
        autoComplete="off"
      />
      {isListOpen && (
        <ul
          id={listId}
          className="absolute left-0 right-0 top-full z-[1000] max-h-64 overflow-auto rounded-md border border-stroke bg-white shadow-lg dark:border-store-card dark:bg-store-panel"
          role="listbox"
          aria-label={label}
        >
          {shown.map((unit, index) => {
            const isActive = index === resolvedIndex;
            const isSelected = unit.code === value;
            return (
              <li
                key={unit.code}
                id={optionId(unit.code)}
                role="option"
                aria-selected={isSelected}
                className={`cursor-pointer px-3 py-2 text-left text-sm ${isActive ? 'bg-gray-2 dark:bg-store-card' : ''} ${isSelected ? 'font-semibold' : ''}`}
                onMouseEnter={() => {
                  setActiveIndex(index);
                }}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  choose(unit);
                }}
              >
                {unit.name}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
