'use client';

import { useEffect, useId, useMemo, useRef, useState, type JSX, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '../../atoms/icon';
import { Input } from '../../atoms/input';
import { cn } from '../../lib/cn';

// Vietnamese administrative names compared without accents and without their unit prefix ("Thành phố", "Tỉnh",
// "Quận", "Phường"...), so "q1", "quan 1" and "Quận 1" or "ha noi" and "Thành phố Hà Nội" match reliably.
const DIACRITICS_PATTERN = /[\u0300-\u036f]/g;
const AREA_PREFIX_PATTERN =
  /^(?:(?:thanh pho|tinh|quan|huyen|thi xa|phuong|xa|thi tran|dac khu)\s+|(?:tp|q|h|tx|p|x|tt)\.\s*|[qp](?=\d))/;
const TWO_LEVEL_COMMUNE_PATTERN = /^P\d+C\d+$/i;

export const normalizeAreaName = (value: string): string =>
  value.normalize('NFD').replace(DIACRITICS_PATTERN, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

export const stripAreaPrefix = (value: string): string =>
  normalizeAreaName(value)
    .replace(AREA_PREFIX_PATTERN, '')
    .replace(/^0+(?=\d)/, '');

export const ADDRESS_MODES = ['new', 'old'] as const;
export type AddressMode = (typeof ADDRESS_MODES)[number];

export interface IAddressUnit {
  readonly code: string;
  readonly name: string;
}

export interface IAddressDraft {
  readonly provinceCode?: string | undefined;
  readonly provinceName?: string | undefined;
  readonly districtCode?: string | undefined;
  readonly districtName?: string | undefined;
  readonly communeCode?: string | undefined;
  readonly communeName?: string | undefined;
  readonly street?: string | undefined;
  readonly latitude?: number | null | undefined;
  readonly longitude?: number | null | undefined;
}

export interface IAddressSuggestion {
  readonly id?: string | undefined;
  readonly placeId?: string | undefined;
  readonly label?: string | undefined;
  readonly street: string;
  readonly latitude?: number | undefined;
  readonly longitude?: number | undefined;
  readonly province?: string | null | undefined;
  readonly district?: string | null | undefined;
  readonly ward?: string | null | undefined;
}

export interface IAddressPickerLabels {
  readonly modeLabel: string;
  readonly modeNew: string;
  readonly modeOld: string;
  readonly province: string;
  readonly provincePlaceholder: string;
  readonly district: string;
  readonly districtPlaceholder: string;
  readonly chooseProvinceFirst: string;
  readonly ward: string;
  readonly wardPlaceholder: string;
  readonly chooseDistrictFirst: string;
  readonly street: string;
  readonly streetPlaceholder: string;
  readonly streetHintNew: string;
  readonly streetHintOld: string;
  readonly useMyLocation: string;
  readonly locating: string;
  readonly showMap: string;
  readonly hideMap: string;
  readonly noMatches: string;
  readonly errorMessage: string;
}

export const DEFAULT_ADDRESS_PICKER_LABELS: IAddressPickerLabels = {
  modeLabel: 'Kiểu địa chỉ',
  modeNew: 'Địa chỉ mới',
  modeOld: 'Địa chỉ cũ',
  province: 'Tỉnh/Thành phố',
  provincePlaceholder: 'Tìm tỉnh/thành',
  district: 'Quận/Huyện',
  districtPlaceholder: 'Tìm quận/huyện',
  chooseProvinceFirst: 'Chọn tỉnh/thành trước',
  ward: 'Phường/Xã',
  wardPlaceholder: 'Tìm phường/xã',
  chooseDistrictFirst: 'Chọn quận/huyện trước',
  street: 'Số nhà, tên đường',
  streetPlaceholder: 'Ví dụ: 12 Lê Lợi',
  streetHintNew: 'Gõ số nhà và tên đường rồi chọn gợi ý: tỉnh/thành và phường/xã được điền sẵn.',
  streetHintOld: 'Gõ số nhà và tên đường rồi chọn gợi ý: tỉnh/thành, quận/huyện và phường/xã được điền sẵn.',
  useMyLocation: 'Vị trí hiện tại',
  locating: 'Đang xác định vị trí…',
  showMap: 'Ghim trên bản đồ',
  hideMap: 'Ẩn bản đồ',
  noMatches: 'Không tìm thấy khu vực phù hợp',
  errorMessage: 'Không tải được danh mục địa chỉ. Vui lòng thử lại sau.',
};

export interface IAddressPickerProps {
  readonly value: IAddressDraft;
  readonly onChange: (nextValue: IAddressDraft) => void;
  readonly mode?: AddressMode | undefined;
  readonly defaultMode?: AddressMode | undefined;
  readonly onModeChange?: ((nextMode: AddressMode) => void) | undefined;
  readonly provinces: readonly IAddressUnit[];
  readonly districts?: readonly IAddressUnit[] | undefined;
  readonly wards: readonly IAddressUnit[];
  readonly suggestions?: readonly IAddressSuggestion[] | undefined;
  readonly onSelectSuggestion?: ((suggestion: IAddressSuggestion) => void) | undefined;
  readonly onLocateClick?: (() => void) | undefined;
  readonly isLocating?: boolean | undefined;
  readonly mapSlot?: ReactNode | undefined;
  readonly isMapOpen?: boolean | undefined;
  readonly defaultMapOpen?: boolean | undefined;
  readonly onMapOpenChange?: ((isOpen: boolean) => void) | undefined;
  readonly isCompact?: boolean | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly hasError?: boolean | undefined;
  readonly errorMessage?: string | undefined;
  readonly idPrefix?: string | undefined;
  readonly labels?: Partial<IAddressPickerLabels> | undefined;
  readonly className?: string | undefined;
}

export const filterAddressUnits = (
  units: readonly IAddressUnit[],
  query: string,
  limit = 80,
): readonly IAddressUnit[] => {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    return units.slice(0, limit);
  }
  const needleBare = stripAreaPrefix(trimmed);
  const needlePlain = normalizeAreaName(trimmed);
  return units
    .filter((unit) => {
      const unitBare = stripAreaPrefix(unit.name);
      const unitPlain = normalizeAreaName(unit.name);
      return (needleBare.length > 0 && unitBare.includes(needleBare)) || unitPlain.includes(needlePlain);
    })
    .slice(0, limit);
};

const CLEAR_AREAS: IAddressDraft = {
  provinceCode: undefined,
  provinceName: undefined,
  districtCode: undefined,
  districtName: undefined,
  communeCode: undefined,
  communeName: undefined,
  latitude: undefined,
  longitude: undefined,
};

const inferAddressMode = (draft: IAddressDraft): AddressMode => {
  if (typeof draft.communeCode === 'string' && draft.communeCode.length > 0) {
    return TWO_LEVEL_COMMUNE_PATTERN.test(draft.communeCode) ? 'new' : 'old';
  }
  if (
    (typeof draft.districtName === 'string' && draft.districtName.length > 0) ||
    (typeof draft.districtCode === 'string' && draft.districtCode.length > 0)
  ) {
    return 'old';
  }
  return 'new';
};

const scrollFieldIntoViewOnMobile = (element: HTMLElement): void => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(max-width: 767px)').matches) {
      element.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }
};

interface IUnitComboboxProps {
  readonly id: string;
  readonly label: string;
  readonly units: readonly IAddressUnit[];
  readonly value?: string | undefined;
  readonly selectedFallbackName?: string | undefined;
  readonly onSelect: (unit: IAddressUnit) => void;
  readonly isDisabled?: boolean | undefined;
  readonly hasError?: boolean | undefined;
  readonly placeholder: string;
  readonly noMatchesLabel: string;
}

const UnitCombobox = ({
  id,
  label,
  units,
  value,
  selectedFallbackName,
  onSelect,
  isDisabled = false,
  hasError = false,
  placeholder,
  noMatchesLabel,
}: IUnitComboboxProps): JSX.Element => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listboxId = `${id}-listbox`;

  useEffect(
    () => () => {
      if (blurTimerRef.current !== null) {
        clearTimeout(blurTimerRef.current);
      }
    },
    [],
  );

  const selectedUnit = useMemo(() => units.find((unit) => unit.code === value), [units, value]);
  const filteredUnits = useMemo(() => filterAddressUnits(units, query), [units, query]);

  const selectUnit = (unit: IAddressUnit): void => {
    onSelect(unit);
    setQuery('');
    setIsOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(0);
        return;
      }
      if (filteredUnits.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredUnits.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(Math.max(0, filteredUnits.length - 1));
        return;
      }
      if (filteredUnits.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + filteredUnits.length) % filteredUnits.length);
      }
      return;
    }

    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        setIsOpen(false);
      }
      return;
    }

    if (event.key === 'Enter') {
      const targetUnit = filteredUnits[highlightedIndex] ?? filteredUnits[0];
      if (targetUnit !== undefined) {
        event.preventDefault();
        selectUnit(targetUnit);
      }
    }
  };

  const displayValue = isOpen ? query : (selectedUnit?.name ?? selectedFallbackName ?? '');

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink dark:text-white">
        {label}
      </label>
      <Input
        id={id}
        value={displayValue}
        placeholder={placeholder}
        disabled={isDisabled}
        hasError={hasError}
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        className="scroll-mt-[88px]"
        onFocus={(event) => {
          if (blurTimerRef.current !== null) {
            clearTimeout(blurTimerRef.current);
            blurTimerRef.current = null;
          }
          setQuery('');
          setHighlightedIndex(0);
          setIsOpen(true);
          scrollFieldIntoViewOnMobile(event.currentTarget);
        }}
        onBlur={() => {
          blurTimerRef.current = setTimeout(() => {
            setIsOpen(false);
          }, 150);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setHighlightedIndex(0);
          if (!isOpen) {
            setIsOpen(true);
          }
        }}
        onKeyDown={handleKeyDown}
      />
      {isOpen && !isDisabled ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="absolute right-0 left-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-control border border-stroke bg-surface py-1 shadow-mu-md dark:border-store-card dark:bg-store-panel"
        >
          {filteredUnits.length > 0 ? (
            filteredUnits.map((unit, index) => {
              const isSelected = unit.code === value;
              const isHighlighted = index === highlightedIndex;
              return (
                <li key={unit.code} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-center px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-gray-2 dark:text-white dark:hover:bg-store-card',
                      isHighlighted && 'bg-gray-2 dark:bg-store-card',
                      isSelected && 'font-semibold text-brand-deep dark:text-brand-glow',
                    )}
                    onMouseDown={(event) => {
                      event.preventDefault();
                    }}
                    onClick={() => {
                      selectUnit(unit);
                    }}
                  >
                    {unit.name}
                  </button>
                </li>
              );
            })
          ) : (
            <li className="px-3 py-2.5 text-sm text-muted dark:text-store-muted">{noMatchesLabel}</li>
          )}
        </ul>
      ) : null}
    </div>
  );
};

export const AddressPicker = ({
  value,
  onChange,
  mode,
  defaultMode,
  onModeChange,
  provinces,
  districts = [],
  wards,
  suggestions = [],
  onSelectSuggestion,
  onLocateClick,
  isLocating = false,
  mapSlot,
  isMapOpen,
  defaultMapOpen,
  onMapOpenChange,
  isCompact = false,
  isDisabled = false,
  hasError = false,
  errorMessage,
  idPrefix,
  labels,
  className,
}: IAddressPickerProps): JSX.Element => {
  const generatedId = useId();
  const resolvedPrefix = idPrefix ?? `address-${generatedId}`;

  const mergedLabels = useMemo<IAddressPickerLabels>(
    () => ({
      ...DEFAULT_ADDRESS_PICKER_LABELS,
      ...labels,
    }),
    [labels],
  );

  const [internalMode, setInternalMode] = useState<AddressMode>(() => defaultMode ?? inferAddressMode(value));
  const currentMode = mode ?? internalMode;

  const hasSavedAddress =
    (typeof value.communeCode === 'string' && value.communeCode.length > 0) ||
    (typeof value.street === 'string' && value.street.trim().length > 0);
  const [isInternalMapOpen, setIsInternalMapOpen] = useState<boolean>(
    () => defaultMapOpen ?? (!isCompact || !hasSavedAddress),
  );
  const isCurrentMapOpen = isMapOpen ?? isInternalMapOpen;

  const [isStreetDropdownOpen, setIsStreetDropdownOpen] = useState(false);
  const streetBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (streetBlurTimerRef.current !== null) {
        clearTimeout(streetBlurTimerRef.current);
      }
    },
    [],
  );

  const handleModeSwitch = (nextMode: AddressMode): void => {
    if (isDisabled || nextMode === currentMode) {
      return;
    }
    if (mode === undefined) {
      setInternalMode(nextMode);
    }
    onModeChange?.(nextMode);
    onChange({
      ...value,
      ...CLEAR_AREAS,
    });
  };

  const handleToggleMap = (): void => {
    const isNextOpen = !isCurrentMapOpen;
    if (isMapOpen === undefined) {
      setIsInternalMapOpen(isNextOpen);
    }
    onMapOpenChange?.(isNextOpen);
  };

  const handleSelectProvince = (province: IAddressUnit): void => {
    if (province.code === value.provinceCode) {
      return;
    }
    onChange({
      ...value,
      ...CLEAR_AREAS,
      provinceCode: province.code,
      provinceName: province.name,
    });
  };

  const handleSelectDistrict = (district: IAddressUnit): void => {
    if (district.code === value.districtCode) {
      return;
    }
    onChange({
      ...value,
      districtCode: district.code,
      districtName: district.name,
      communeCode: undefined,
      communeName: undefined,
      latitude: undefined,
      longitude: undefined,
    });
  };

  const handleSelectWard = (ward: IAddressUnit): void => {
    if (ward.code === value.communeCode) {
      return;
    }
    onChange({
      ...value,
      communeCode: ward.code,
      communeName: ward.name,
      latitude: undefined,
      longitude: undefined,
    });
  };

  const handleSuggestionPick = (suggestion: IAddressSuggestion): void => {
    setIsStreetDropdownOpen(false);
    if (onSelectSuggestion !== undefined) {
      onSelectSuggestion(suggestion);
      return;
    }
    onChange({
      ...value,
      street: suggestion.street,
      ...(suggestion.latitude !== undefined ? { latitude: suggestion.latitude } : {}),
      ...(suggestion.longitude !== undefined ? { longitude: suggestion.longitude } : {}),
    });
  };

  const hasProvince = typeof value.provinceCode === 'string' && value.provinceCode.length > 0;
  const hasDistrict = typeof value.districtCode === 'string' && value.districtCode.length > 0;
  const hasQuickActions = onLocateClick !== undefined || mapSlot !== undefined;
  const shouldShowError = hasError || (typeof errorMessage === 'string' && errorMessage.trim().length > 0);
  const shouldShowSuggestions = isStreetDropdownOpen && !isDisabled && suggestions.length > 0;
  const suggestionsListboxId = `${resolvedPrefix}-street-suggestions`;

  return (
    <div className={cn('grid gap-3', className)}>
      {shouldShowError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {errorMessage ?? mergedLabels.errorMessage}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="radiogroup"
          aria-label={mergedLabels.modeLabel}
          className="inline-grid w-full grid-cols-2 rounded-control bg-[#f0f0ec] p-1 sm:w-auto dark:bg-white/10"
        >
          {ADDRESS_MODES.map((option) => {
            const isActive = currentMode === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={isActive}
                disabled={isDisabled}
                onClick={() => {
                  handleModeSwitch(option);
                }}
                className={cn(
                  'min-h-11 cursor-pointer rounded-lg px-3.5 text-[13px] font-semibold whitespace-nowrap transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy-900 disabled:cursor-not-allowed disabled:opacity-55',
                  isActive
                    ? 'bg-surface text-navy-800 shadow-card dark:bg-navy-800/60 dark:text-white'
                    : 'text-[#555e71] hover:text-ink dark:text-store-muted dark:hover:text-white',
                )}
              >
                {option === 'new' ? mergedLabels.modeNew : mergedLabels.modeOld}
              </button>
            );
          })}
        </div>

        {hasQuickActions ? (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            {onLocateClick !== undefined ? (
              <button
                type="button"
                disabled={isDisabled || isLocating}
                onClick={onLocateClick}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-navy-800/20 bg-navy-800/[0.06] px-3 text-[13px] font-semibold text-navy-800 transition-colors hover:bg-navy-800/[0.12] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy-900 disabled:cursor-progress disabled:opacity-60 dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="3.5" />
                  <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
                  <circle cx="12" cy="12" r="7.5" />
                </svg>
                <span>{isLocating ? mergedLabels.locating : mergedLabels.useMyLocation}</span>
              </button>
            ) : null}

            {mapSlot !== undefined ? (
              <button
                type="button"
                aria-expanded={isCurrentMapOpen}
                disabled={isDisabled}
                onClick={handleToggleMap}
                className={cn(
                  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-control border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy-900 disabled:cursor-not-allowed disabled:opacity-55',
                  isCurrentMapOpen
                    ? 'border-navy-800 bg-navy-800 text-white hover:bg-navy-900 dark:border-ivory-line dark:bg-ivory-line dark:text-navy-950'
                    : 'border-navy-800/20 bg-navy-800/[0.06] text-navy-800 hover:bg-navy-800/[0.12] dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]',
                )}
              >
                <Icon name="pin" size={16} strokeWidth={1.8} />
                <span>{isCurrentMapOpen ? mergedLabels.hideMap : mergedLabels.showMap}</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {isCurrentMapOpen && mapSlot !== undefined ? (
        <div
          data-slot="address-map"
          className="overflow-hidden rounded-card border border-ivory-line dark:border-strokedark"
        >
          {mapSlot}
        </div>
      ) : null}

      {currentMode === 'new' ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <UnitCombobox
            id={`${resolvedPrefix}-province`}
            label={mergedLabels.province}
            placeholder={mergedLabels.provincePlaceholder}
            units={provinces}
            value={value.provinceCode}
            selectedFallbackName={value.provinceName}
            isDisabled={isDisabled}
            hasError={hasError}
            noMatchesLabel={mergedLabels.noMatches}
            onSelect={handleSelectProvince}
          />
          <UnitCombobox
            id={`${resolvedPrefix}-ward`}
            label={mergedLabels.ward}
            placeholder={hasProvince ? mergedLabels.wardPlaceholder : mergedLabels.chooseProvinceFirst}
            units={wards}
            value={value.communeCode}
            selectedFallbackName={value.communeName}
            isDisabled={isDisabled || !hasProvince}
            hasError={hasError}
            noMatchesLabel={mergedLabels.noMatches}
            onSelect={handleSelectWard}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <UnitCombobox
            id={`${resolvedPrefix}-province`}
            label={mergedLabels.province}
            placeholder={mergedLabels.provincePlaceholder}
            units={provinces}
            value={value.provinceCode}
            selectedFallbackName={value.provinceName}
            isDisabled={isDisabled}
            hasError={hasError}
            noMatchesLabel={mergedLabels.noMatches}
            onSelect={handleSelectProvince}
          />
          <UnitCombobox
            id={`${resolvedPrefix}-district`}
            label={mergedLabels.district}
            placeholder={hasProvince ? mergedLabels.districtPlaceholder : mergedLabels.chooseProvinceFirst}
            units={districts}
            value={value.districtCode}
            selectedFallbackName={value.districtName}
            isDisabled={isDisabled || !hasProvince}
            hasError={hasError}
            noMatchesLabel={mergedLabels.noMatches}
            onSelect={handleSelectDistrict}
          />
          <UnitCombobox
            id={`${resolvedPrefix}-ward`}
            label={mergedLabels.ward}
            placeholder={hasDistrict ? mergedLabels.wardPlaceholder : mergedLabels.chooseDistrictFirst}
            units={wards}
            value={value.communeCode}
            selectedFallbackName={value.communeName}
            isDisabled={isDisabled || !hasDistrict}
            hasError={hasError}
            noMatchesLabel={mergedLabels.noMatches}
            onSelect={handleSelectWard}
          />
        </div>
      )}

      <div className="relative flex flex-col gap-1.5">
        <label htmlFor={`${resolvedPrefix}-street`} className="text-sm font-medium text-ink dark:text-white">
          {mergedLabels.street}
        </label>
        <Input
          id={`${resolvedPrefix}-street`}
          value={value.street ?? ''}
          placeholder={mergedLabels.streetPlaceholder}
          disabled={isDisabled}
          hasError={hasError}
          aria-describedby={`${resolvedPrefix}-street-hint`}
          aria-expanded={suggestions.length > 0 ? shouldShowSuggestions : undefined}
          aria-controls={shouldShowSuggestions ? suggestionsListboxId : undefined}
          autoComplete="street-address"
          className="scroll-mt-[88px]"
          onFocus={(event) => {
            if (streetBlurTimerRef.current !== null) {
              clearTimeout(streetBlurTimerRef.current);
              streetBlurTimerRef.current = null;
            }
            setIsStreetDropdownOpen(true);
            scrollFieldIntoViewOnMobile(event.currentTarget);
          }}
          onChange={(event) => {
            setIsStreetDropdownOpen(true);
            onChange({
              ...value,
              street: event.target.value,
            });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && isStreetDropdownOpen) {
              setIsStreetDropdownOpen(false);
            }
          }}
          onBlur={() => {
            streetBlurTimerRef.current = setTimeout(() => {
              setIsStreetDropdownOpen(false);
            }, 200);
          }}
        />

        {shouldShowSuggestions ? (
          <ul
            id={suggestionsListboxId}
            role="listbox"
            aria-label={mergedLabels.street}
            className="absolute right-0 left-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-control border border-stroke bg-surface py-1 shadow-mu-md dark:border-store-card dark:bg-store-panel"
          >
            {suggestions.map((suggestion, index) => {
              const areaLine = [suggestion.ward, suggestion.district, suggestion.province]
                .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
                .join(', ');
              const suggestionKey =
                suggestion.id ??
                suggestion.placeId ??
                `${suggestion.street}-${suggestion.latitude ?? index}-${suggestion.longitude ?? index}`;

              return (
                <li key={suggestionKey} role="option" aria-selected={false}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full cursor-pointer flex-col justify-center px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-gray-2 dark:text-white dark:hover:bg-store-card"
                    onMouseDown={(event) => {
                      event.preventDefault();
                    }}
                    onClick={() => {
                      handleSuggestionPick(suggestion);
                    }}
                  >
                    <span className="block font-semibold">{suggestion.street}</span>
                    {areaLine.length > 0 ? (
                      <span className="block text-xs text-body dark:text-store-muted">{areaLine}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <p id={`${resolvedPrefix}-street-hint`} className="sr-only">
        {currentMode === 'new' ? mergedLabels.streetHintNew : mergedLabels.streetHintOld}
      </p>
    </div>
  );
};
