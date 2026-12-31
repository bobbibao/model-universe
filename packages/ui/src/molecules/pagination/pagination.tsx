import { type JSX, type ReactNode } from 'react';
import { Icon } from '../../atoms/icon';
import { cn } from '../../lib/cn';

export type PaginationRangeItem = number | 'ellipsis';

export interface IPaginationLabels {
  readonly navigationLabel: string;
  readonly previousLabel: string;
  readonly nextLabel: string;
  readonly firstLabel: string;
  readonly lastLabel: string;
  readonly pageLabel: (page: number) => string;
}

export interface IPaginationProps {
  readonly page: number;
  readonly totalPages: number;
  readonly onPageChange: (page: number) => void;
  readonly siblingCount?: number | undefined;
  readonly shouldShowFirstLast?: boolean | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly summary?: ReactNode | undefined;
  readonly labels?: Partial<IPaginationLabels> | undefined;
  readonly className?: string | undefined;
}

const DEFAULT_PAGINATION_LABELS: IPaginationLabels = {
  navigationLabel: 'Phân trang',
  previousLabel: 'Trước',
  nextLabel: 'Sau',
  firstLabel: 'Trang đầu',
  lastLabel: 'Trang cuối',
  pageLabel: (targetPage) => `Trang ${targetPage}`,
};

/**
 * Computes visible page numbers with `'ellipsis'` gaps, adapted from `StorePagination.tsx`.
 * Single-page gaps are expanded directly so an ellipsis never replaces a lone page number.
 */
export const buildPaginationRange = (
  page: number,
  totalPages: number,
  siblingCount = 1,
): readonly PaginationRangeItem[] => {
  const safeTotal = Math.trunc(totalPages);
  if (safeTotal < 1) {
    return [];
  }

  const safePage = Math.min(Math.max(Math.trunc(page), 1), safeTotal);
  const safeSiblings = Math.max(0, Math.trunc(siblingCount));

  const candidates = new Set<number>([1, safeTotal]);
  for (let offset = -safeSiblings; offset <= safeSiblings; offset += 1) {
    const candidate = safePage + offset;
    if (candidate >= 1 && candidate <= safeTotal) {
      candidates.add(candidate);
    }
  }

  const sorted = [...candidates].sort((left, right) => left - right);
  const range: PaginationRangeItem[] = [];

  for (let index = 0; index < sorted.length; index += 1) {
    const current = sorted[index];
    if (current === undefined) {
      continue;
    }

    if (index > 0) {
      const previous = sorted[index - 1];
      if (previous !== undefined) {
        const gap = current - previous;
        if (gap === 2) {
          range.push(previous + 1);
        } else if (gap > 2) {
          range.push('ellipsis');
        }
      }
    }

    range.push(current);
  }

  return range;
};

const CONTROL_BUTTON_CLASS =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-admin-line bg-surface px-2.5 text-xs font-medium text-ink transition-colors duration-150 ease-mu select-none hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 dark:border-strokedark dark:bg-boxdark dark:text-bodydark1 dark:hover:border-brand-glow dark:hover:text-brand-glow';

const DoubleChevronIcon = ({ direction }: { readonly direction: 'left' | 'right' }): JSX.Element => (
  <svg
    width={16}
    height={16}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="inline-block shrink-0"
  >
    {direction === 'left' ? (
      <>
        <path d="m11 17-5-5 5-5" />
        <path d="m18 17-5-5 5-5" />
      </>
    ) : (
      <>
        <path d="m6 17 5-5-5-5" />
        <path d="m13 17 5-5-5-5" />
      </>
    )}
  </svg>
);

export const Pagination = ({
  page,
  totalPages,
  onPageChange,
  siblingCount = 1,
  shouldShowFirstLast = false,
  isDisabled = false,
  summary,
  labels,
  className,
}: IPaginationProps): JSX.Element | null => {
  const safeTotal = Math.trunc(totalPages);
  if (safeTotal < 1) {
    return null;
  }

  const safePage = Math.min(Math.max(Math.trunc(page), 1), safeTotal);
  const resolvedLabels: IPaginationLabels = {
    navigationLabel: labels?.navigationLabel ?? DEFAULT_PAGINATION_LABELS.navigationLabel,
    previousLabel: labels?.previousLabel ?? DEFAULT_PAGINATION_LABELS.previousLabel,
    nextLabel: labels?.nextLabel ?? DEFAULT_PAGINATION_LABELS.nextLabel,
    firstLabel: labels?.firstLabel ?? DEFAULT_PAGINATION_LABELS.firstLabel,
    lastLabel: labels?.lastLabel ?? DEFAULT_PAGINATION_LABELS.lastLabel,
    pageLabel: labels?.pageLabel ?? DEFAULT_PAGINATION_LABELS.pageLabel,
  };

  const canGoPrevious = !isDisabled && safePage > 1;
  const canGoNext = !isDisabled && safePage < safeTotal;
  const items = buildPaginationRange(safePage, safeTotal, siblingCount);

  const handleSelectPage = (targetPage: number): void => {
    if (isDisabled || targetPage === safePage || targetPage < 1 || targetPage > safeTotal) {
      return;
    }
    onPageChange(targetPage);
  };

  return (
    <nav
      aria-label={resolvedLabels.navigationLabel}
      className={cn(
        'flex flex-wrap items-center justify-between gap-4 border-t border-admin-line pt-4 dark:border-strokedark',
        summary === undefined ? 'justify-center sm:justify-end' : '',
        className,
      )}
    >
      {summary !== undefined && (
        <div className="text-xs text-admin-muted tabular-nums dark:text-bodydark" data-slot="pagination-summary">
          {summary}
        </div>
      )}

      <div className="inline-flex flex-wrap items-center gap-0.5">
        {shouldShowFirstLast && (
          <button
            type="button"
            aria-label={resolvedLabels.firstLabel}
            disabled={!canGoPrevious}
            onClick={() => {
              handleSelectPage(1);
            }}
            className={CONTROL_BUTTON_CLASS}
          >
            <DoubleChevronIcon direction="left" />
          </button>
        )}

        <button
          type="button"
          aria-label={resolvedLabels.previousLabel}
          disabled={!canGoPrevious}
          onClick={() => {
            handleSelectPage(safePage - 1);
          }}
          className={cn(CONTROL_BUTTON_CLASS, 'sm:px-3')}
        >
          <Icon name="chevron-left" size={16} />
          <span className="hidden sm:inline">{resolvedLabels.previousLabel}</span>
        </button>

        <ol className="flex items-center gap-1">
          {items.map((item, index) => {
            if (item === 'ellipsis') {
              return (
                <li
                  key={`ellipsis-${index}`}
                  aria-hidden="true"
                  className="inline-flex min-h-11 min-w-8 items-center justify-center text-sm text-muted select-none dark:text-bodydark"
                >
                  …
                </li>
              );
            }

            const isCurrentPage = item === safePage;

            return (
              <li key={item}>
                <button
                  type="button"
                  aria-label={resolvedLabels.pageLabel(item)}
                  aria-current={isCurrentPage ? 'page' : undefined}
                  disabled={isDisabled}
                  onClick={() => {
                    handleSelectPage(item);
                  }}
                  className={cn(
                    CONTROL_BUTTON_CLASS,
                    'tabular-nums',
                    isCurrentPage
                      ? 'border-navy-900 bg-navy-900 font-semibold text-white shadow-mu-sm hover:border-navy-900 hover:bg-navy-900 hover:text-white dark:border-brand dark:bg-brand dark:text-brand-ink dark:hover:border-brand dark:hover:bg-brand'
                      : '',
                  )}
                >
                  {item}
                </button>
              </li>
            );
          })}
        </ol>

        <button
          type="button"
          aria-label={resolvedLabels.nextLabel}
          disabled={!canGoNext}
          onClick={() => {
            handleSelectPage(safePage + 1);
          }}
          className={cn(CONTROL_BUTTON_CLASS, 'sm:px-3')}
        >
          <span className="hidden sm:inline">{resolvedLabels.nextLabel}</span>
          <Icon name="chevron-right" size={16} />
        </button>

        {shouldShowFirstLast && (
          <button
            type="button"
            aria-label={resolvedLabels.lastLabel}
            disabled={!canGoNext}
            onClick={() => {
              handleSelectPage(safeTotal);
            }}
            className={CONTROL_BUTTON_CLASS}
          >
            <DoubleChevronIcon direction="right" />
          </button>
        )}
      </div>
    </nav>
  );
};
