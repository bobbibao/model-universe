/** The least a row with two lines takes; the table of `@mu/ui` draws it as high. */
const ROW_PX = 57;
/** The bar above the page, the row of filters, the head and the foot of the table, and the space around them. */
const FRAME_PX = 226;
const PHONE_ROWS = 10;
const MIN_ROWS = 5;
const MAX_ROWS = 50;

/** One strip of figures above a list. */
export const FIGURES_PX = 96;
/** One row of tabs. */
export const TABS_PX = 48;

/**
 * How many records a list asks for: as many as fit in the window, so that nobody scrolls to reach the end of a page.
 * `abovePx` is what else stands above the table.
 */
export const rowsInWindow = (abovePx = 0): number => {
  if (globalThis.innerWidth < 1024) return PHONE_ROWS;
  const rows = Math.floor((globalThis.innerHeight - FRAME_PX - abovePx) / ROW_PX);
  return Math.min(MAX_ROWS, Math.max(MIN_ROWS, rows));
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
  totalPages: Math.max(1, Math.ceil(total / perPage)),
});
