'use client';

import {
  columnVisibilityFeature,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnVisibilityState,
  type RowData,
  type SortingState,
  type Updater,
} from '@tanstack/react-table';
import { type JSX, type MouseEvent, type ReactNode, useContext, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../atoms/icon';
import { Skeleton } from '../../atoms/skeleton';
import { useLocalStorage } from '../../hooks/use-local-storage';
import { cn } from '../../lib/cn';
import { ListToolbarContext } from '../../lib/list-toolbar';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../molecules/dropdown-menu';
import { Pagination, type IPaginationLabels } from '../../molecules/pagination';

const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
});

export type DataTableSortDirection = 'asc' | 'desc';

export interface IDataTableSortState {
  readonly key: string;
  readonly direction: DataTableSortDirection;
}

export interface IDataTablePagination {
  readonly page: number;
  readonly totalPages: number;
  readonly total: number;
  readonly hasPreviousPage?: boolean | undefined;
  readonly hasNextPage?: boolean | undefined;
}

export interface IDataTableLabels {
  readonly loading: string;
  readonly empty: string;
  readonly compactRows: string;
  readonly columns: string;
  readonly restoreColumns: string;
  readonly tableRegion: string;
  readonly recordCount: (count: number) => string;
  readonly openRecord: (id: string) => string;
  readonly paginationSummary: (page: number, totalPages: number, total: number) => string;
  readonly pagination?: Partial<IPaginationLabels> | undefined;
}

export interface IDataTableColumn<TData extends RowData> {
  readonly key: string;
  readonly header: ReactNode;
  readonly accessorFn?: ((row: TData) => unknown) | undefined;
  readonly isSortable?: boolean | undefined;
  readonly isEssential?: boolean | undefined;
  readonly isSelection?: boolean | undefined;
  readonly className?: string | undefined;
  readonly render?: ((row: TData) => ReactNode) | undefined;
}

export interface IDataTableProps<TData extends RowData> {
  readonly columns: readonly IDataTableColumn<TData>[];
  readonly data: readonly TData[];
  readonly rowKey: (row: TData) => string | number;
  readonly title?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly isLoading?: boolean | undefined;
  readonly emptyText?: ReactNode | undefined;
  readonly onRowClick?: ((row: TData) => void) | undefined;
  /** A click anywhere in a row follows its first link. The link stays, for the keyboard and for a new tab. */
  readonly isRowLink?: boolean | undefined;
  readonly sort?: IDataTableSortState | undefined;
  readonly defaultSort?: IDataTableSortState | undefined;
  readonly onSortChange?: ((sort: IDataTableSortState) => void) | undefined;
  readonly pagination?: IDataTablePagination | undefined;
  readonly onPageChange?: ((page: number) => void) | undefined;
  readonly isCompactRows?: boolean | undefined;
  readonly shouldMergeToolbar?: boolean | undefined;
  readonly summary?: ReactNode | false | undefined;
  readonly paginationSummary?: ReactNode | undefined;
  readonly storageKey?: string | undefined;
  readonly labels?: Partial<IDataTableLabels> | undefined;
  readonly className?: string | undefined;
}

const DEFAULT_DATA_TABLE_LABELS: IDataTableLabels = {
  loading: 'Đang tải…',
  empty: 'Không có dữ liệu.',
  compactRows: 'Hàng gọn',
  columns: 'Cột hiển thị',
  restoreColumns: 'Khôi phục cột mặc định',
  tableRegion: 'Bảng dữ liệu',
  recordCount: (count) => `${count} bản ghi`,
  openRecord: (id) => `Mở bản ghi ${id}`,
  paginationSummary: (page, totalPages, total) => `Trang ${page}/${Math.max(1, totalPages)} · ${total} bản ghi`,
};

/** Rows that stand for those on their way, each as wide as a name may be. */
const WAITING_ROWS = ['w-2/5', 'w-1/3', 'w-1/2', 'w-1/4', 'w-5/12', 'w-3/8'] as const;
/** From here on the rows come together: nobody waits for the hundredth. */
const LAST_STAGGERED_ROW = 12;

/** What does something of its own in a row; beside the box that chooses a row, a click was meant for the box. */
const OWN_CLICK = 'a, button, input, select, textarea, label, summary, [role="button"], [data-selection]';

/** As if the link itself was clicked, with the keys that were held: with Ctrl or ⌘ it opens in a new tab. */
const followRowLink = (event: MouseEvent<HTMLTableRowElement>): void => {
  const { currentTarget: row, target } = event;
  // A window opened from the row is no part of it on the page, but its clicks arrive here too.
  if (!(target instanceof Element) || !row.contains(target) || target.closest(OWN_CLICK)) return;
  if (window.getSelection()?.toString()) return;
  const keys = { ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey };
  row
    .querySelector('a[href]')
    ?.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, ...keys }));
};

const readRowValue = (row: unknown, key: string): unknown => {
  if (typeof row === 'object' && row !== null && key in row) {
    return (row as Readonly<Record<string, unknown>>)[key];
  }
  return undefined;
};

const formatCellValue = (value: unknown): string => {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return '';
};

const SortIndicator = ({ direction }: { readonly direction: DataTableSortDirection | undefined }): JSX.Element => (
  <span aria-hidden="true" className="ml-1 inline-flex flex-col text-[0.5rem] leading-[8px]">
    <span className={direction === 'asc' ? 'text-brand dark:text-brand-glow' : 'opacity-35'}>▲</span>
    <span className={direction === 'desc' ? 'text-brand dark:text-brand-glow' : 'opacity-35'}>▼</span>
  </span>
);

interface IDataTableViewProps<TData extends RowData> extends Omit<IDataTableProps<TData>, 'storageKey'> {
  readonly isCompactPreference: boolean;
  readonly onCompactPreferenceChange: (value: boolean) => void;
  readonly columnVisibility: ColumnVisibilityState;
  readonly onColumnVisibilityChange: (
    value: ColumnVisibilityState | ((previous: ColumnVisibilityState) => ColumnVisibilityState),
  ) => void;
}

const DataTableView = <TData extends RowData>({
  columns,
  data,
  rowKey,
  title,
  actions,
  isLoading = false,
  emptyText,
  onRowClick,
  isRowLink = false,
  sort,
  defaultSort,
  onSortChange,
  pagination,
  onPageChange,
  isCompactRows = false,
  shouldMergeToolbar = false,
  summary,
  paginationSummary,
  labels,
  className,
  isCompactPreference,
  onCompactPreferenceChange,
  columnVisibility,
  onColumnVisibilityChange,
}: IDataTableViewProps<TData>): JSX.Element => {
  const tableId = useId();
  const pageToolbar = useContext(ListToolbarContext);
  const isFitted = pageToolbar !== null;
  const isManualSorting = onSortChange !== undefined;

  const [internalSorting, setInternalSorting] = useState<SortingState>(() =>
    defaultSort !== undefined ? [{ id: defaultSort.key, desc: defaultSort.direction === 'desc' }] : [],
  );

  const sortingState = useMemo<SortingState>(() => {
    if (sort !== undefined) {
      return [{ id: sort.key, desc: sort.direction === 'desc' }];
    }
    if (isManualSorting) {
      return [];
    }
    return internalSorting;
  }, [internalSorting, isManualSorting, sort]);

  const recordCount = labels?.recordCount ?? DEFAULT_DATA_TABLE_LABELS.recordCount;
  const resolvedLabels: IDataTableLabels = {
    loading: labels?.loading ?? DEFAULT_DATA_TABLE_LABELS.loading,
    empty: labels?.empty ?? DEFAULT_DATA_TABLE_LABELS.empty,
    compactRows: labels?.compactRows ?? DEFAULT_DATA_TABLE_LABELS.compactRows,
    columns: labels?.columns ?? DEFAULT_DATA_TABLE_LABELS.columns,
    restoreColumns: labels?.restoreColumns ?? DEFAULT_DATA_TABLE_LABELS.restoreColumns,
    tableRegion: labels?.tableRegion ?? DEFAULT_DATA_TABLE_LABELS.tableRegion,
    recordCount,
    openRecord: labels?.openRecord ?? DEFAULT_DATA_TABLE_LABELS.openRecord,
    paginationSummary:
      labels?.paginationSummary ??
      ((page, totalPages, total) => `Trang ${page}/${Math.max(1, totalPages)} · ${recordCount(total)}`),
    pagination: labels?.pagination,
  };

  const firstContentColumnKey = useMemo(() => {
    const firstNonSelection = columns.find((column) => column.isSelection !== true);
    return firstNonSelection?.key ?? columns[0]?.key;
  }, [columns]);

  const columnByKey = useMemo(() => {
    const map = new Map<string, IDataTableColumn<TData>>();
    for (const column of columns) {
      map.set(column.key, column);
    }
    return map;
  }, [columns]);

  const tableData = useMemo(() => [...data], [data]);

  const tableColumns = useMemo<ColumnDef<typeof dataTableFeatures, TData>[]>(
    () =>
      columns.map((column) => {
        const isLockedColumn =
          column.key === firstContentColumnKey || column.isEssential === true || column.isSelection === true;

        return {
          id: column.key,
          accessorFn: (row) =>
            column.accessorFn !== undefined ? column.accessorFn(row) : readRowValue(row, column.key),
          enableSorting: column.isSortable === true,
          enableHiding: !isLockedColumn,
        };
      }),
    [columns, firstContentColumnKey],
  );

  const handleSortingChange = (updater: Updater<SortingState>): void => {
    const nextSorting = typeof updater === 'function' ? updater(sortingState) : updater;
    if (isManualSorting) {
      const primarySort = nextSorting[0];
      if (primarySort !== undefined) {
        onSortChange({
          key: primarySort.id,
          direction: primarySort.desc ? 'desc' : 'asc',
        });
      }
      return;
    }
    setInternalSorting(nextSorting);
  };

  const handleColumnVisibilityChange = (updater: Updater<ColumnVisibilityState>): void => {
    onColumnVisibilityChange((previous) => (typeof updater === 'function' ? updater(previous) : updater));
  };

  const table = useTable({
    features: dataTableFeatures,
    data: tableData,
    columns: tableColumns,
    getRowId: (row) => String(rowKey(row)),
    state: {
      sorting: sortingState,
      columnVisibility,
    },
    onSortingChange: handleSortingChange,
    onColumnVisibilityChange: handleColumnVisibilityChange,
    manualSorting: isManualSorting,
    enableMultiSort: false,
    enableSortingRemoval: false,
    sortDescFirst: false,
  });

  const isCompactActive = isCompactRows || isCompactPreference;
  const hasTitle = title !== undefined && title !== null && title !== false;
  const hasActions = actions !== undefined && actions !== null && actions !== false;
  const visibleColumns = table.getVisibleLeafColumns();
  const visibleColumnCount = Math.max(1, visibleColumns.length);
  const rows = table.getRowModel().rows;
  const pickerColumns = table
    .getAllLeafColumns()
    .filter((tableColumn) => columnByKey.get(tableColumn.id)?.isSelection !== true);
  const hasHiddenColumns = pickerColumns.some((tableColumn) => !tableColumn.getIsVisible());

  const firstVisibleContentColumnId = visibleColumns.find(
    (tableColumn) => columnByKey.get(tableColumn.id)?.isSelection !== true,
  )?.id;

  const cellPaddingClass = isCompactActive ? 'px-3 py-1 text-xs' : 'px-3 py-2 text-[0.8125rem]';
  const headerPaddingClass = 'h-11 px-3 py-2 text-[0.6875rem]';

  const shouldShowToolbarCount =
    summary !== false && !(isFitted && onPageChange !== undefined && summary === undefined);
  const count = shouldShowToolbarCount ? (
    <span role="status" aria-live="polite" className="text-xs font-medium text-admin-muted dark:text-bodydark">
      {isLoading ? resolvedLabels.loading : (summary ?? resolvedLabels.recordCount(pagination?.total ?? data.length))}
    </span>
  ) : null;
  const viewMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-button border border-admin-line bg-surface px-3.5 text-xs font-medium whitespace-nowrap text-ink transition-colors duration-150 ease-mu hover:bg-cream-soft focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand dark:border-strokedark dark:bg-boxdark dark:text-bodydark1 dark:hover:bg-meta-4 dark:hover:text-white"
        >
          <Icon name="columns" size={16} />
          <span>{resolvedLabels.columns}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {pickerColumns.map((tableColumn) => {
          const definition = columnByKey.get(tableColumn.id);
          return (
            <DropdownMenuCheckboxItem
              key={tableColumn.id}
              checked={tableColumn.getIsVisible()}
              isDisabled={!tableColumn.getCanHide()}
              onSelect={(event) => {
                event.preventDefault();
              }}
              onCheckedChange={(isChecked) => {
                tableColumn.toggleVisibility(isChecked);
              }}
            >
              {definition?.header ?? tableColumn.id}
            </DropdownMenuCheckboxItem>
          );
        })}
        <DropdownMenuSeparator />
        {isCompactRows ? null : (
          <DropdownMenuCheckboxItem
            checked={isCompactPreference}
            onSelect={(event) => {
              event.preventDefault();
            }}
            onCheckedChange={onCompactPreferenceChange}
          >
            {resolvedLabels.compactRows}
          </DropdownMenuCheckboxItem>
        )}
        <DropdownMenuItem
          isDisabled={!hasHiddenColumns}
          onSelect={() => {
            onColumnVisibilityChange({});
          }}
        >
          {resolvedLabels.restoreColumns}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div
      data-slot="data-table"
      data-compact={isCompactActive ? 'true' : 'false'}
      aria-busy={isLoading ? true : undefined}
      className={cn(
        isFitted
          ? 'flex min-w-0 flex-1 flex-col md:min-h-0'
          : 'overflow-hidden rounded-[var(--radius-table)] bg-surface',
        className,
      )}
    >
      {!isFitted && !shouldMergeToolbar && (hasTitle || hasActions) ? (
        <div
          data-slot="data-table-toolbar"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-line px-3 py-3 dark:border-strokedark"
        >
          {hasTitle ? <h2 className="text-base font-semibold text-ink dark:text-white">{title}</h2> : <span />}
          {hasActions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}

      {pageToolbar ? (
        <>
          {pageToolbar.countSlot && count ? createPortal(count, pageToolbar.countSlot) : null}
          {pageToolbar.viewSlot
            ? createPortal(
                <>
                  {actions}
                  {viewMenu}
                </>,
                pageToolbar.viewSlot,
              )
            : null}
        </>
      ) : (
        <div
          data-slot="data-table-viewbar"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-line p-3 dark:border-strokedark"
        >
          <div className="flex flex-wrap items-center gap-2">
            {count}
            {shouldMergeToolbar && hasActions ? (
              <div className="flex flex-wrap items-center gap-2">{actions}</div>
            ) : null}
          </div>
          <div className="ml-auto">{viewMenu}</div>
        </div>
      )}

      <div
        data-slot="data-table-scroll"
        role="region"
        aria-label={typeof title === 'string' ? title : resolvedLabels.tableRegion}
        tabIndex={0}
        className={cn(
          'relative max-w-full overflow-x-auto [container-type:inline-size] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand',
          isFitted ? 'md:min-h-0 md:flex-1 md:overflow-y-auto' : '',
        )}
      >
        <table id={tableId} className="w-full border-collapse text-left">
          {typeof title === 'string' ? <caption className="sr-only">{title}</caption> : null}
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-admin-line text-admin-muted dark:border-strokedark dark:text-bodydark"
              >
                {headerGroup.headers.map((header) => {
                  const definition = columnByKey.get(header.column.id);
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const sortDirection: DataTableSortDirection | undefined =
                    sorted === 'asc' || sorted === 'desc' ? sorted : undefined;
                  const ariaSort: 'ascending' | 'descending' | 'none' | undefined = canSort
                    ? sortDirection === 'asc'
                      ? 'ascending'
                      : sortDirection === 'desc'
                        ? 'descending'
                        : 'none'
                    : undefined;

                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={ariaSort}
                      className={cn(
                        'bg-cream-soft font-semibold normal-case tracking-normal whitespace-nowrap select-none shadow-[inset_0_-1px_0_var(--color-admin-line)] dark:bg-boxdark-2 dark:shadow-[inset_0_-1px_0_var(--color-strokedark)]',
                        // It stays while the rows of a list that fills the window pass under it.
                        isFitted ? 'sticky top-0 z-10' : '',
                        headerPaddingClass,
                        definition?.className,
                      )}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex min-h-7 cursor-pointer items-center text-left text-inherit transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55 max-sm:min-h-11 dark:hover:text-white"
                        >
                          {definition?.header}
                          <SortIndicator direction={sortDirection} />
                        </button>
                      ) : (
                        definition?.header
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>

          {/* The rows of before stay, paler, until those of the next page are there: nothing jumps. */}
          <tbody
            className={cn(
              'transition-opacity duration-200 ease-mu',
              isLoading && rows.length > 0 && 'pointer-events-none opacity-45',
            )}
          >
            {isLoading && rows.length === 0 ? (
              WAITING_ROWS.map((width, index) => (
                <tr
                  key={width}
                  style={{ animationDelay: `${index * 60}ms` }}
                  className="h-[var(--table-row-height,58px)] animate-appear border-b border-admin-line last:border-b-0"
                >
                  <td colSpan={visibleColumnCount} className="px-3">
                    <div className="flex items-center gap-4">
                      {index === 0 ? (
                        <span role="status" aria-label={resolvedLabels.loading} className="sr-only">
                          {resolvedLabels.loading}
                        </span>
                      ) : null}
                      <Skeleton className="size-9 shrink-0" />
                      <Skeleton shape="pill" className={cn('h-3.5', width)} />
                      <Skeleton shape="pill" className="ml-auto h-3.5 w-24" />
                    </div>
                  </td>
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumnCount} className="px-4 py-12 text-center text-admin-muted dark:text-bodydark">
                  {/* As wide as what is seen of the table, so that its words are read without scrolling. */}
                  <div className="sticky left-4 flex w-[calc(100cqw-2rem)] flex-col items-center justify-center gap-2">
                    <Icon name="box" size={32} className="opacity-70" />
                    <p className="text-sm">{emptyText ?? resolvedLabels.empty}</p>
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row, index) => {
                const recordId = String(rowKey(row.original));
                return (
                  <tr
                    key={row.id}
                    style={{ animationDelay: `${Math.min(index, LAST_STAGGERED_ROW) * 24}ms` }}
                    onClick={
                      onRowClick !== undefined
                        ? () => {
                            onRowClick(row.original);
                          }
                        : isRowLink
                          ? followRowLink
                          : undefined
                    }
                    className={cn(
                      'h-[var(--table-row-height,58px)] animate-settle border-b border-admin-line transition-colors last:border-b-0 hover:bg-mist-veil',
                      onRowClick !== undefined || isRowLink ? 'cursor-pointer' : '',
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const definition = columnByKey.get(cell.column.id);
                      const isPrimaryOpenCell =
                        onRowClick !== undefined && cell.column.id === firstVisibleContentColumnId;
                      // Called here, not through FlexRender: that mounts the cell anew, and drops its focus, whenever a page
                      // builds its columns while it renders.
                      const content =
                        definition?.render !== undefined
                          ? definition.render(row.original)
                          : formatCellValue(cell.getValue());

                      return (
                        <td
                          key={cell.id}
                          data-selection={definition?.isSelection === true || undefined}
                          className={cn(
                            'align-middle text-ink tabular-nums dark:text-bodydark1',
                            cellPaddingClass,
                            definition?.className,
                          )}
                        >
                          {isPrimaryOpenCell ? (
                            <button
                              type="button"
                              aria-label={resolvedLabels.openRecord(recordId)}
                              onClick={(event) => {
                                event.stopPropagation();
                                onRowClick(row.original);
                              }}
                              className="cursor-pointer text-left font-medium text-ink underline decoration-dotted underline-offset-4 transition-colors hover:text-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-white dark:hover:text-brand-glow"
                            >
                              {content}
                            </button>
                          ) : (
                            content
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {onPageChange !== undefined ? (
        <Pagination
          page={pagination?.page ?? 1}
          totalPages={Math.max(1, pagination?.totalPages ?? 1)}
          onPageChange={onPageChange}
          shouldShowFirstLast
          isDisabled={isLoading || pagination === undefined}
          summary={
            pagination !== undefined
              ? (paginationSummary ??
                resolvedLabels.paginationSummary(pagination.page, pagination.totalPages, pagination.total))
              : resolvedLabels.loading
          }
          labels={resolvedLabels.pagination}
          className="shrink-0 border-t border-admin-line bg-surface px-3 py-2 dark:border-strokedark dark:bg-boxdark"
        />
      ) : null}
    </div>
  );
};

interface IPersistedDataTableProps<TData extends RowData> extends Omit<IDataTableProps<TData>, 'storageKey'> {
  readonly storageKey: string;
}

const PersistedDataTable = <TData extends RowData>({
  storageKey,
  ...props
}: IPersistedDataTableProps<TData>): JSX.Element => {
  const [isCompactPreference, setIsCompactPreference] = useLocalStorage<boolean>(`${storageKey}:compact`, false);
  const [columnVisibility, setColumnVisibility] = useLocalStorage<ColumnVisibilityState>(`${storageKey}:columns`, {});

  return (
    <DataTableView
      {...props}
      isCompactPreference={isCompactPreference}
      onCompactPreferenceChange={setIsCompactPreference}
      columnVisibility={columnVisibility}
      onColumnVisibilityChange={setColumnVisibility}
    />
  );
};

const EphemeralDataTable = <TData extends RowData>(props: Omit<IDataTableProps<TData>, 'storageKey'>): JSX.Element => {
  const [isCompactPreference, setIsCompactPreference] = useState(false);
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});

  return (
    <DataTableView
      {...props}
      isCompactPreference={isCompactPreference}
      onCompactPreferenceChange={setIsCompactPreference}
      columnVisibility={columnVisibility}
      onColumnVisibilityChange={setColumnVisibility}
    />
  );
};

export const DataTable = <TData extends RowData>({ storageKey, ...props }: IDataTableProps<TData>): JSX.Element => {
  if (storageKey !== undefined && storageKey !== '') {
    return <PersistedDataTable storageKey={storageKey} {...props} />;
  }
  return <EphemeralDataTable {...props} />;
};
