import { act, fireEvent, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SaleEventPage from '@/app/[locale]/su-kien/[id]/page';
import DealsPage from '@/app/[locale]/uu-dai/page';
import { SaleShelf } from '@/features/sales/components/sale-shelf';
import { SaleSplash } from '@/features/sales/components/sale-splash';
import { saleEventOf, stubShopApi, stubShopApiFailure } from './fake-shop-api';
import { renderPage } from './render-page';
import { fakeVisitorApi } from './visitor-api';

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404');
  },
}));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/uu-dai',
  useRouter: () => ({ push: vi.fn() }),
  Link: ({
    href,
    children,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { readonly href: string; readonly children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
  stubShopApi();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const deals = (locale: string) => DealsPage({ params: Promise.resolve({ locale }) });
const eventPage = (id: string) => SaleEventPage({ params: Promise.resolve({ locale: 'vi', id }) });

describe('sale events', () => {
  it('shows what is on sale now, until when, with the way to its page', async () => {
    renderPage(await deals('vi'));
    const event = within(screen.getByRole('region', { name: 'Sự kiện ưu đãi' }));
    expect(event.getByRole('heading', { name: 'Sale 1' })).toBeInTheDocument();
    expect(event.getByLabelText('Thời gian còn lại')).toHaveTextContent(/^Kết thúc sau1 ngày1[56] giờ\d+ phút$/);
    expect(event.getByRole('link', { name: /Xem tất cả 1 mẫu/ })).toHaveAttribute('href', '/su-kien/1');
    expect(event.getByText('800.000')).toBeInTheDocument();
    expect(screen.queryByText('Sale 2')).not.toBeInTheDocument();
  });

  it('keeps the other offers when there are no events to show', async () => {
    stubShopApiFailure();
    renderPage(await deals('en'), 'en');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("Today's offers");
  });

  it('announces a sale with the price a customer still pays today', async () => {
    renderPage(await eventPage('2'));
    expect(screen.getByText('SẮP DIỄN RA')).toBeInTheDocument();
    expect(screen.getByText('−20%')).toBeInTheDocument();
    expect(screen.getByText(/^1\.000\.000/)).toBeInTheDocument();
    expect(screen.queryByText(/800\.000/)).not.toBeInTheDocument();
  });

  it('says that a sale is over', async () => {
    renderPage(await eventPage('3'));
    expect(screen.getByText('Sự kiện ưu đãi này đã kết thúc.')).toBeInTheDocument();
  });

  it('keeps showing a running sale when an earlier event in the list has ended', () => {
    renderPage(
      <SaleShelf
        events={[saleEventOf(1, 'ended', -100), saleEventOf(2, 'running', -2)]}
        renderedAt={new Date().toISOString()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Sale 2' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sale 1/ })).toBeNull();
  });

  it('skips intervals when no sale is live and pauses SaleShelf countdown on hidden tabs', () => {
    vi.useFakeTimers();
    const setSpy = vi.spyOn(globalThis, 'setInterval');
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    const shelfIntervals = () => setSpy.mock.calls.filter(([, delay]) => delay === 30_000);
    try {
      const { unmount } = renderPage(
        <SaleShelf events={[saleEventOf(1, 'ended', -100)]} renderedAt={new Date().toISOString()} />,
      );
      expect(shelfIntervals()).toHaveLength(0);
      unmount();

      renderPage(<SaleShelf events={[saleEventOf(1, 'running', -2)]} renderedAt={new Date().toISOString()} />);
      expect(shelfIntervals()).toHaveLength(1);

      const clearsBeforeHide = clearSpy.mock.calls.length;
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      fireEvent(document, new Event('visibilitychange'));
      expect(clearSpy.mock.calls.length).toBeGreaterThan(clearsBeforeHide);

      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      fireEvent(document, new Event('visibilitychange'));
      expect(shelfIntervals()).toHaveLength(2);
    } finally {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      setSpy.mockRestore();
      clearSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it.each(['99', 'abc', '0'])('has no page for %s', async (id) => {
    await expect(eventPage(id)).rejects.toThrow('404');
  });

  it('traps Tab focus inside SaleSplash and returns focus on Escape', async () => {
    vi.useFakeTimers();
    localStorage.clear();
    fakeVisitorApi({ 'GET /api/v1/sales': { body: [saleEventOf(1, 'running', -2)] } });
    vi.spyOn(globalThis, 'matchMedia').mockImplementation(
      (media) =>
        ({
          matches: true,
          media,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    try {
      renderPage(
        <>
          <button type="button">Outside trigger</button>
          <SaleSplash />
        </>,
        'en',
      );
      const trigger = screen.getByRole('button', { name: 'Outside trigger' });
      trigger.focus();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1700);
        await vi.dynamicImportSettled();
      });
      const dialog = screen.getByRole('dialog');
      const closeButton = within(dialog).getByRole('button', { name: 'Close' });
      const laterButton = within(dialog).getByRole('button', { name: 'Maybe later' });

      laterButton.focus();
      fireEvent.keyDown(window, { key: 'Tab' });
      expect(closeButton).toHaveFocus();

      fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
      expect(laterButton).toHaveFocus();

      fireEvent.keyDown(window, { key: 'Escape' });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(trigger).toHaveFocus();
    } finally {
      vi.useRealTimers();
      localStorage.clear();
    }
  });
});
