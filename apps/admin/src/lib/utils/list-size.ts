/** Preferred desktop row height (px), matching the model (`catalog-table-layout.ts`). */
const PREFERRED_ROW_PX = 64;
/** Minimum desktop row height (px); rows never compress below this. */
const MIN_ROW_PX = 58;
/** What compact rows save, for whoever chose them on the appearance page: two lines of text still fit. */
const COMPACT_SAVING_PX = 10;
const isCompact = (): boolean => document.documentElement.dataset.density === 'compact';
/** Below this viewport width (px) a list switches to phone layout. */
export const PHONE_WIDTH_PX = 768;
export const PHONE_ROWS = 10;
export const MAX_ROWS = 100;

interface ITableLayout {
  readonly pageSize: number;
  readonly rowHeight: number;
}

const clampLimit = (maxRows: number): number => {
  if (!Number.isFinite(maxRows)) return MAX_ROWS;
  return Math.max(1, Math.min(MAX_ROWS, Math.trunc(maxRows)));
};

/**
 * Pure desktop row count and stretched row height for an available table body height.
 * Returns `null` when the height is invalid or collapsed (`< 1px`).
 */
export const tableLayoutOf = (bodyHeight: number, maxRows = MAX_ROWS): ITableLayout | null => {
  if (!Number.isFinite(bodyHeight) || bodyHeight < 1) return null;
  const limit = clampLimit(maxRows);
  const savingPx = isCompact() ? COMPACT_SAVING_PX : 0;
  const preferredRows = Math.ceil(bodyHeight / (PREFERRED_ROW_PX - savingPx));
  const rowsAtMinimumHeight = Math.max(1, Math.floor(bodyHeight / (MIN_ROW_PX - savingPx)));
  const pageSize = Math.max(1, Math.min(limit, preferredRows, rowsAtMinimumHeight));
  return { pageSize, rowHeight: bodyHeight / pageSize };
};

/** Fixed row count on phones (`< 768px`), still bounded by the endpoint limit. */
export const phoneRowsOf = (maxRows = MAX_ROWS): number => Math.min(clampLimit(maxRows), PHONE_ROWS);

/** Keeps the first record on screen in view when `pageSize` changes: `floor(firstRecord / nextSize) + 1`. */
export const pageForNewSize = (currentPage: number, previousSize: number, nextSize: number): number => {
  const safePage = Math.max(1, Math.trunc(currentPage) || 1);
  const safePrevious = Math.max(1, Math.trunc(previousSize) || 1);
  const safeNext = Math.max(1, Math.trunc(nextSize) || 1);
  const firstRecord = (safePage - 1) * safePrevious;
  return Math.floor(firstRecord / safeNext) + 1;
};

interface IAnsweredPage {
  readonly page: number;
  readonly perPage: number;
  readonly total: number;
}

/** Where a list is, as `DataTable` wants it. */
export const paginationOf = ({ page, perPage, total }: IAnsweredPage) => ({
  page,
  total,
  totalPages: Math.max(1, Math.ceil(total / Math.max(1, perPage))),
});

export const TABS_PX = 48;
const FRAME_PX = 226;

/** Estimate the available height for parts lists before the table is mounted. */
export const rowsInWindow = (abovePx = 0): number =>
  globalThis.innerWidth < PHONE_WIDTH_PX
    ? PHONE_ROWS
    : (tableLayoutOf(globalThis.innerHeight - FRAME_PX - abovePx, 50)?.pageSize ?? PHONE_ROWS);
