import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMeasuredList } from '../src/hooks/use-measured-list';
import { useTablePageSize } from '../src/hooks/use-table-page-size';
import { MAX_ROWS, pageForNewSize, PHONE_ROWS, phoneRowsOf, tableLayoutOf } from '../src/lib/utils/list-size';
import { supplier } from './catalog-fixtures';
import { NOBODY, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

describe('table layout rules', () => {
  it('returns null for invalid, zero, or negative heights', () => {
    expect(tableLayoutOf(0)).toBeNull();
    expect(tableLayoutOf(-100)).toBeNull();
    expect(tableLayoutOf(Number.NaN)).toBeNull();
    expect(tableLayoutOf(Number.POSITIVE_INFINITY)).toBeNull();
    expect(tableLayoutOf(Number.NEGATIVE_INFINITY)).toBeNull();
  });

  it('fits small heights to at least 1 row and never compresses desktop rows below 58px', () => {
    expect(tableLayoutOf(40)).toEqual({ pageSize: 1, rowHeight: 40 });
    expect(tableLayoutOf(60)).toEqual({ pageSize: 1, rowHeight: 60 });
    expect(tableLayoutOf(580)).toEqual({ pageSize: 10, rowHeight: 58 });
    expect(tableLayoutOf(640)).toEqual({ pageSize: 10, rowHeight: 64 });
    const layout = tableLayoutOf(650);
    expect(layout?.pageSize).toBe(11);
    expect(layout?.rowHeight).toBeCloseTo(650 / 11, 5);
    expect(layout!.rowHeight).toBeGreaterThanOrEqual(58);
  });

  it('caps large heights at 100 rows or the endpoint limit', () => {
    expect(tableLayoutOf(20_000)).toEqual({ pageSize: MAX_ROWS, rowHeight: 200 });
    expect(tableLayoutOf(20_000, 50)).toEqual({ pageSize: 50, rowHeight: 400 });
    expect(phoneRowsOf()).toBe(PHONE_ROWS);
    expect(phoneRowsOf(6)).toBe(6);
  });

  it('keeps the first visible record on screen when page size changes', () => {
    expect(pageForNewSize(1, 10, 20)).toBe(1);
    // Page 3 at 10 rows starts at record index 20 -> page 2 at 20 rows (indices 20..39).
    expect(pageForNewSize(3, 10, 20)).toBe(2);
    // Page 2 at 15 rows starts at record index 15 -> page 2 at 10 rows (indices 10..19).
    expect(pageForNewSize(2, 15, 10)).toBe(2);
    // Page 3 at 12 rows starts at record index 24 -> page 3 at 10 rows (indices 20..29).
    expect(pageForNewSize(3, 12, 10)).toBe(3);
    // Same size keeps the same page.
    expect(pageForNewSize(4, 12, 12)).toBe(4);
  });
});

describe('useTablePageSize and useMeasuredList', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document.documentElement, 'clientHeight');
  });

  it('waits until the real table height is known, then fetches once and keeps the page when resized', async () => {
    vi.useFakeTimers();
    let resizeCallback: ResizeObserverCallback | undefined;
    class ControlledResizeObserver implements ResizeObserver {
      public constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback;
      }
      public disconnect(): void {
        return;
      }
      public observe(): void {
        return;
      }
      public unobserve(): void {
        return;
      }
    }
    vi.stubGlobal('ResizeObserver', ControlledResizeObserver);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);

    Object.defineProperty(document.documentElement, 'clientHeight', { value: 900, configurable: true });
    let tableHeight = 0;

    const loaded: { readonly page: number; readonly perPage: number }[] = [];
    const Probe = () => {
      const ref = useRef<HTMLDivElement>(null);
      const [page, setPage] = useState(3);
      const { pageSize } = useMeasuredList({
        containerRef: ref,
        page,
        queryKey: 'all',
        onPageChange: setPage,
        load: (requestedPage, perPage) => {
          loaded.push({ page: requestedPage, perPage });
          return Promise.resolve({ requestedPage, perPage });
        },
      });
      return (
        <div ref={ref} data-page={page} data-size={pageSize}>
          <div data-slot="data-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                </tr>
              </thead>
            </table>
          </div>
        </div>
      );
    };

    const { container } = render(<Probe />);
    const scrollRegion = container.querySelector<HTMLElement>('[data-slot="data-table-scroll"]')!;
    Object.defineProperty(scrollRegion, 'clientHeight', {
      get: () => tableHeight,
      configurable: true,
    });

    // Collapsed (height 0 in real viewport): must not ask the server yet.
    expect(loaded).toEqual([]);

    // Layout completes at 626px (body = 626 - 45 - 1 = 580px -> 10 rows at 58px).
    tableHeight = 626;
    act(() => {
      resizeCallback?.([], {} as ResizeObserver);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(loaded).toEqual([{ page: 3, perPage: 10 }]);
    expect(scrollRegion.style.getPropertyValue('--table-row-height')).toBe('58px');

    // Resize taller to 1326px (body = 1280px -> 20 rows at 64px): page 3 (first record 20) moves to page 2,
    // and only a single request fires after debounce.
    tableHeight = 1326;
    act(() => {
      resizeCallback?.([], {} as ResizeObserver);
    });
    // Still debouncing: no request on every pixel.
    expect(loaded).toHaveLength(1);

    await act(async () => {
      vi.advanceTimersByTime(150);
      await Promise.resolve();
    });
    expect(loaded).toEqual([
      { page: 3, perPage: 10 },
      { page: 2, perPage: 20 },
    ]);
  });

  it('uses 10 rows on a phone viewport below 768px', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 767px)',
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));

    const PhoneProbe = () => {
      const ref = useRef<HTMLDivElement>(null);
      const pageSize = useTablePageSize(ref);
      return (
        <div ref={ref} data-testid="phone-probe" data-size={pageSize}>
          <div data-slot="data-table-scroll" />
        </div>
      );
    };

    const { getByTestId } = render(<PhoneProbe />);
    await waitFor(() => {
      expect(getByTestId('phone-probe')).toHaveAttribute('data-size', '10');
    });
  });
});

describe('measured list error handling and request stability', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends 401 refusals through the route error boundary to sign-in with the return path', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let isExpired = false;
    stubAdminApi({
      'GET me': () => ({ body: isExpired ? NOBODY : signedIn('ADMIN') }),
      'GET suppliers': () => {
        isExpired = true;
        return refusal(401, 'UNAUTHORIZED');
      },
    });

    const { address } = openAdmin('/suppliers?status=active');
    expect(await screen.findByRole('heading', { name: 'Đăng nhập quản trị' })).toBeInTheDocument();
    expect(address()).toBe('/login?next=%2Fsuppliers%3Fstatus%3Dactive');
  });

  it('shows the missing-rights error page on 403 and does not keep re-requesting the server', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET suppliers': () => refusal(403, 'FORBIDDEN'),
    });

    openAdmin('/suppliers');
    expect(await screen.findByRole('heading', { name: 'Không có quyền truy cập' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'GET suppliers')).toHaveLength(1);
  });

  it('keeps the previous rows and shows an alert when a later page fails with 500', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET suppliers': () => {
        attempts += 1;
        if (attempts === 2) {
          return { status: 500, body: { code: 'internal', message: 'Internal error' } };
        }
        return {
          body: {
            items: [
              {
                ...supplier,
                contactName: 'Minh',
                contactPhone: null,
                contactEmail: null,
                website: null,
                isActive: true,
              },
            ],
            page: 1,
            perPage: 10,
            total: 25,
          },
        };
      },
    });

    openAdmin('/suppliers');
    expect(await screen.findByText(supplier.name)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trang 2' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thực hiện được.');
    expect(screen.getByText(supplier.name)).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'GET suppliers')).toHaveLength(2);
  });

  it('fetches an empty list only once and does not re-request after rendering the empty state', async () => {
    let resizeCallback: ResizeObserverCallback | undefined;
    class ObservingStub implements ResizeObserver {
      public constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback;
      }
      public disconnect(): void {
        return;
      }
      public observe(): void {
        return;
      }
      public unobserve(): void {
        return;
      }
    }
    vi.stubGlobal('ResizeObserver', ObservingStub);

    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET suppliers': () => ({ body: { items: [], page: 1, perPage: 10, total: 0 } }),
    });

    openAdmin('/suppliers');
    expect(await screen.findByText(/^Chưa có nhà cung cấp nào\./)).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'GET suppliers')).toHaveLength(1);

    // Even if ResizeObserver fires again after the empty state renders, the size is unchanged so no new fetch fires.
    act(() => {
      resizeCallback?.([], {} as ResizeObserver);
    });
    await waitFor(() => {
      expect(calls.filter(({ call }) => call === 'GET suppliers')).toHaveLength(1);
    });
  });
});
