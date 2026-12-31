'use client';

import { type ComponentPropsWithRef, type JSX, type ReactNode, useContext } from 'react';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { cn } from '../../lib/cn';
import { ListToolbarContext } from '../../lib/list-toolbar';
import { SearchBox } from '../../molecules/search-box';

export interface IActiveFilterChip {
  readonly id: string;
  readonly label: string;
  readonly group?: string | undefined;
  readonly onRemove: () => void;
}

export interface IFilterBarLabels {
  readonly regionLabel: string;
  readonly appliedFiltersLabel: string;
  readonly clearAllLabel: string;
  readonly clearSearchLabel: string;
  readonly removeFilterLabel: (label: string) => string;
}

const DEFAULT_FILTER_BAR_LABELS: IFilterBarLabels = {
  regionLabel: 'Bộ lọc',
  appliedFiltersLabel: 'Bộ lọc đang dùng',
  clearAllLabel: 'Xóa tất cả',
  clearSearchLabel: 'Xóa tìm kiếm',
  removeFilterLabel: (label) => `Bỏ lọc ${label}`,
};

export interface IFilterBarProps extends Omit<ComponentPropsWithRef<'div'>, 'children'> {
  readonly searchValue?: string | undefined;
  readonly onSearchChange?: ((value: string) => void) | undefined;
  readonly onSearchSubmit?: ((value: string) => void) | undefined;
  readonly searchPlaceholder?: string | undefined;
  readonly isSearchLoading?: boolean | undefined;
  readonly children?: ReactNode | undefined;
  readonly sortControl?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly activeFilters?: readonly IActiveFilterChip[] | undefined;
  readonly onClearAll?: (() => void) | undefined;
  readonly labels?: Partial<IFilterBarLabels> | undefined;
}

export const FilterBar = ({
  searchValue,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder,
  isSearchLoading = false,
  children,
  sortControl,
  actions,
  activeFilters,
  onClearAll,
  labels,
  className,
  ...restProps
}: IFilterBarProps): JSX.Element => {
  const resolvedLabels: IFilterBarLabels = {
    regionLabel: labels?.regionLabel ?? DEFAULT_FILTER_BAR_LABELS.regionLabel,
    appliedFiltersLabel: labels?.appliedFiltersLabel ?? DEFAULT_FILTER_BAR_LABELS.appliedFiltersLabel,
    clearAllLabel: labels?.clearAllLabel ?? DEFAULT_FILTER_BAR_LABELS.clearAllLabel,
    clearSearchLabel: labels?.clearSearchLabel ?? DEFAULT_FILTER_BAR_LABELS.clearSearchLabel,
    removeFilterLabel: labels?.removeFilterLabel ?? DEFAULT_FILTER_BAR_LABELS.removeFilterLabel,
  };

  const isInToolbar = useContext(ListToolbarContext) !== null;
  const hasSearch = searchValue !== undefined || onSearchChange !== undefined || onSearchSubmit !== undefined;
  const hasChildren = children !== undefined && children !== null && children !== false;
  const hasSortControl = sortControl !== undefined && sortControl !== null && sortControl !== false;
  const hasActions = actions !== undefined && actions !== null && actions !== false;
  const hasTrailingControls = hasSortControl || hasActions;
  const hasTopRow = hasSearch || hasChildren || hasTrailingControls;
  const hasActiveFilters = activeFilters !== undefined && activeFilters.length > 0;

  return (
    <div
      role="region"
      aria-label={resolvedLabels.regionLabel}
      data-slot="filter-bar"
      className={cn(
        isInToolbar
          ? ''
          : 'rounded-[var(--radius-table)] border border-admin-line bg-surface p-3 shadow-[var(--shadow-admin-card)] dark:border-strokedark dark:bg-boxdark',
        className,
      )}
      {...restProps}
    >
      {hasTopRow ? (
        <div className={cn('flex flex-wrap items-center gap-2', isInToolbar ? 'md:flex-nowrap' : '')}>
          {hasSearch ? (
            <SearchBox
              value={searchValue}
              onValueChange={onSearchChange}
              onSearchSubmit={onSearchSubmit}
              placeholder={searchPlaceholder}
              clearLabel={resolvedLabels.clearSearchLabel}
              isLoading={isSearchLoading}
              hasLeadingIcon={false}
              className={cn('min-w-44 flex-1', isInToolbar ? 'max-md:basis-full' : '')}
            />
          ) : null}

          {hasChildren ? (
            <div data-slot="filter-bar-controls" className="flex flex-wrap items-center gap-2">
              {children}
            </div>
          ) : null}

          {hasTrailingControls ? (
            <div data-slot="filter-bar-trailing" className="ml-auto flex flex-wrap items-center gap-2">
              {hasSortControl ? sortControl : null}
              {hasActions ? actions : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {hasActiveFilters ? (
        <div
          role="group"
          aria-label={resolvedLabels.appliedFiltersLabel}
          data-slot="filter-bar-chips"
          className={cn(
            'flex flex-wrap items-center gap-2',
            hasTopRow ? (isInToolbar ? 'mt-2' : 'mt-3 border-t border-admin-line pt-3 dark:border-strokedark') : '',
          )}
        >
          {activeFilters.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.onRemove}
              aria-label={resolvedLabels.removeFilterLabel(chip.label)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-ivory-line bg-cream px-3.5 py-1.5 text-xs font-medium text-ink transition-colors duration-150 ease-mu hover:border-brand-deep hover:bg-brand-soft hover:text-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:border-strokedark dark:bg-meta-4 dark:text-bodydark1 dark:hover:border-brand-glow dark:hover:text-white"
            >
              {chip.group !== undefined && chip.group !== '' ? (
                <span className="text-muted dark:text-bodydark2">{chip.group}:</span>
              ) : null}
              <span>{chip.label}</span>
              <Icon name="close" size={14} />
            </button>
          ))}

          {onClearAll !== undefined ? (
            <Button variant="link" size="sm" onClick={onClearAll}>
              {resolvedLabels.clearAllLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
