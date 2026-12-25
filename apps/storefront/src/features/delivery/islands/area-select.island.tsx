'use client';

import { type IAddressUnit, normalizeAreaName, stripAreaPrefix } from '@mu/ui';
import { useMemo, useState } from 'react';
import { makeRoomFor } from '../make-room';

const MOST_SHOWN = 80;
/** A click on a choice comes after the field lost the focus. */
const CLOSE_AFTER_MS = 150;

const fits = ({ name }: IAddressUnit, query: string): boolean =>
  stripAreaPrefix(name).includes(stripAreaPrefix(query)) || normalizeAreaName(name).includes(normalizeAreaName(query));

export interface IAreaSelectIslandProps {
  readonly label: string;
  readonly placeholder: string;
  readonly units: readonly IAddressUnit[];
  readonly value: string | undefined;
  readonly isDisabled?: boolean;
  readonly onChange: (unit: IAddressUnit) => void;
}

/** One area out of a list, found by typing. */
export const AreaSelectIsland = ({
  label,
  placeholder,
  units,
  value,
  isDisabled = false,
  onChange,
}: IAreaSelectIslandProps) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const selected = units.find(({ code }) => code === value);
  const shown = useMemo(
    () => (query ? units.filter((unit) => fits(unit, query)) : units).slice(0, MOST_SHOWN),
    [units, query],
  );
  const choose = (unit: IAddressUnit): void => {
    onChange(unit);
    setIsOpen(false);
  };

  return (
    <label className="mu-field relative">
      {label}
      <input
        value={isOpen ? query : (selected?.name ?? '')}
        placeholder={placeholder}
        disabled={isDisabled}
        onFocus={(event) => {
          setQuery('');
          setIsOpen(true);
          makeRoomFor(event.currentTarget);
        }}
        onBlur={() => {
          setTimeout(() => {
            setIsOpen(false);
          }, CLOSE_AFTER_MS);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          const [first] = shown;
          if (event.key !== 'Enter' || !first) return;
          event.preventDefault();
          choose(first);
        }}
        role="combobox"
        aria-expanded={isOpen}
        autoComplete="off"
      />
      {isOpen && shown.length > 0 && (
        <ul
          className="absolute left-0 right-0 top-full z-[1000] max-h-64 overflow-auto rounded-md border border-stroke bg-white shadow-lg dark:border-store-card dark:bg-store-panel"
          role="listbox"
        >
          {shown.map((unit) => (
            <li key={unit.code}>
              <button
                type="button"
                className={`w-full px-3 py-2 text-left text-sm hover:bg-gray-2 dark:hover:bg-store-card ${unit.code === value ? 'font-semibold' : ''}`}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  choose(unit);
                }}
              >
                {unit.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
};
