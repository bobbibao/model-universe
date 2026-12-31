import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';
import { MAX_ROWS, pageForNewSize, PHONE_WIDTH_PX, phoneRowsOf, tableLayoutOf } from '../lib/utils/list-size';

// The table header is at least 44px tall plus its 1px rule; a cell with taller content (such as a select-all box)
// makes it taller. Measure from each cell's child content, never from the row box itself: while loading, a stretched
// table can grow the header row, which changes the page size, reloads the list, shrinks the header again, and flickers
// between two sizes without end.
const HEADER_HEIGHT_PX = 45;
/** Collapsed lines add half a pixel at both ends, enough for a scroll bar beside a table that fits. */
const COLLAPSED_LINE_PX = 1;
const RESIZE_DEBOUNCE_MS = 150;
const SCROLL_REGION_SELECTOR = '[data-slot="data-table-scroll"]';

const headerHeightOf = (region: HTMLElement): number => {
  let height = HEADER_HEIGHT_PX;
  for (const cell of region.querySelectorAll<HTMLElement>('thead th')) {
    const style = getComputedStyle(cell);
    const content = Math.max(0, ...Array.from(cell.children, (child) => child.getBoundingClientRect().height));
    if (content > 0) {
      const paddingTop = parseFloat(style.paddingTop) || 0;
      const paddingBottom = parseFloat(style.paddingBottom) || 0;
      height = Math.max(height, content + paddingTop + paddingBottom);
    }
  }
  return Math.ceil(height);
};

const findScrollRegion = (container: HTMLElement): HTMLElement | null => {
  if (container.matches(SCROLL_REGION_SELECTOR)) return container;
  const regions = container.querySelectorAll<HTMLElement>(SCROLL_REGION_SELECTOR);
  for (const region of regions) {
    if (region.clientHeight > 0) return region;
  }
  return regions[0] ?? null;
};

const isPhoneViewport = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia(`(max-width: ${PHONE_WIDTH_PX - 1}px)`).matches) {
    return true;
  }
  return window.innerWidth > 0 && window.innerWidth < PHONE_WIDTH_PX;
};

interface IUseTablePageSizeOptions {
  /** Current 1-based page number, used to preserve the first record on screen when the size changes. */
  readonly page?: number | undefined;
  /** Called with `(nextPage, nextSize)` when a resize changes `pageSize` and moves the current page. */
  readonly onPageSizeChange?: ((nextPage: number, nextSize: number) => void) | undefined;
  /** Maximum `perPage` accepted by the list's endpoint (defaults to 100). */
  readonly maxRows?: number | undefined;
  /** This many rows whatever fits; the table then scrolls. */
  readonly fixedRows?: number | undefined;
  /** Re-measure when layout context changes (such as switching tabs or toggling figures). */
  readonly layoutKey?: string | number | boolean | undefined;
}

/**
 * Measures the real scroll region of a `DataTable` and returns how many rows fit in the space that is left.
 * Returns `0` until the table has been measured, updates `--table-row-height` on desktop, and debounces resizes.
 */
export const useTablePageSize = (
  containerRef: RefObject<HTMLElement | null>,
  options: IUseTablePageSizeOptions = {},
): number => {
  const { page = 1, onPageSizeChange, maxRows = MAX_ROWS, fixedRows, layoutKey } = options;
  const [pageSize, setPageSize] = useState(0);
  const committedSizeRef = useRef(0);
  const pageRef = useRef(page);
  pageRef.current = page;

  const notifyPageChange = useEffectEvent((nextPage: number, nextSize: number) => {
    onPageSizeChange?.(nextPage, nextSize);
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const region = findScrollRegion(container);
    if (!region) return;

    let frameId = 0;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    const commitSize = (nextSize: number): void => {
      const previousSize = committedSizeRef.current;
      if (nextSize === previousSize) return;
      committedSizeRef.current = nextSize;
      if (previousSize > 0) {
        const nextPage = pageForNewSize(pageRef.current, previousSize, nextSize);
        if (nextPage !== pageRef.current) {
          notifyPageChange(nextPage, nextSize);
        }
      }
      setPageSize(nextSize);
    };

    const computeSize = (): number | null => {
      if (fixedRows !== undefined) {
        region.style.removeProperty('--table-row-height');
        return fixedRows;
      }
      if (isPhoneViewport()) {
        region.style.removeProperty('--table-row-height');
        return phoneRowsOf(maxRows);
      }
      const height = region.clientHeight;
      if (height < 1) {
        // In a real browser, a zero-height region is collapsed (e.g. inactive tab): wait for ResizeObserver.
        // In a layout-less DOM (jsdom), documentElement also has zero height: fall back to a safe size.
        if (document.documentElement.clientHeight > 0) return null;
        region.style.removeProperty('--table-row-height');
        return phoneRowsOf(maxRows);
      }
      const layout = tableLayoutOf(height - headerHeightOf(region) - COLLAPSED_LINE_PX, maxRows);
      if (!layout) return null;
      region.style.setProperty('--table-row-height', `${layout.rowHeight}px`);
      return layout.pageSize;
    };

    const measure = (immediate: boolean): void => {
      const nextSize = computeSize();
      if (nextSize === null) return;
      if (immediate || committedSizeRef.current === 0) {
        if (timerId !== undefined) {
          clearTimeout(timerId);
          timerId = undefined;
        }
        commitSize(nextSize);
        return;
      }
      if (nextSize === committedSizeRef.current) {
        if (timerId !== undefined) {
          clearTimeout(timerId);
          timerId = undefined;
        }
        return;
      }
      if (timerId !== undefined) clearTimeout(timerId);
      timerId = setTimeout(() => {
        timerId = undefined;
        const settled = computeSize();
        if (settled !== null) commitSize(settled);
      }, RESIZE_DEBOUNCE_MS);
    };

    const scheduleResize = (): void => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        measure(false);
      });
    };

    const observer = new ResizeObserver(scheduleResize);
    observer.observe(region);
    window.addEventListener('resize', scheduleResize);
    measure(true);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', scheduleResize);
      cancelAnimationFrame(frameId);
      if (timerId !== undefined) clearTimeout(timerId);
    };
  }, [containerRef, maxRows, fixedRows, layoutKey]);

  return pageSize;
};
