import { act, fireEvent, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShopPage from '@/app/[locale]/cua-hang/page';
import { CatalogPage } from '@/features/catalog/pages/catalog-page';
import { EMPTY_FILTER_CHOICES, type IFilterChoices } from '@/features/catalog/utils/data';
import { parseCatalogSearch } from '@/features/catalog/utils/search';
import { CATEGORIES, productOf, stubShopApi, stubShopApiFailure } from './fake-shop-api';
import { renderPage } from './render-page';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404');
  },
}));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/cua-hang',
  useRouter: () => router,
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

const CHOICES: IFilterChoices = {
  ...EMPTY_FILTER_CHOICES,
  brandNames: ['Bandai'],
  scales: ['1/100'],
  maxListPriceVnd: 2_000_000,
};

beforeEach(() => {
  vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  router.push.mockReset();
  router.refresh.mockReset();
  stubShopApi();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('the catalog page', () => {
  it('shows a retryable error alert when the catalog API is unavailable', async () => {
    stubShopApiFailure();
    renderPage(await ShopPage({ params: Promise.resolve({ locale: 'vi' }), searchParams: Promise.resolve({}) }));
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa tải được bộ sưu tập. Vui lòng thử lại.');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it('keeps filters and jumps to the last valid page when the requested page is out of range', () => {
    const search = parseCatalogSearch({ brand: 'Bandai', page: '5' });
    renderPage(
      <CatalogPage
        title="Cửa hàng"
        categories={CATEGORIES}
        choices={CHOICES}
        search={search}
        products={{ items: [], page: 5, perPage: 12, total: 24 }}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Trang này không còn mô hình nào.' })).toBeInTheDocument();
    expect(screen.queryByText(/49–24/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Trước' }));
    expect(router.push).toHaveBeenCalledWith('/cua-hang?brand=Bandai&page=2', { scroll: false });

    router.push.mockReset();
    fireEvent.click(screen.getAllByRole('button', { name: 'Đến trang 2' })[0]!);
    expect(router.push).toHaveBeenCalledWith('/cua-hang?brand=Bandai&page=2', { scroll: false });
  });

  it('resets max price to the catalog ceiling when cleared instead of setting it to zero', () => {
    vi.useFakeTimers();
    const search = parseCatalogSearch({ maxPrice: '500000' });
    renderPage(
      <CatalogPage
        title="Cửa hàng"
        categories={CATEGORIES}
        choices={CHOICES}
        search={search}
        products={{ items: [productOf({ id: 1 })], page: 1, perPage: 12, total: 1 }}
      />,
    );

    const maxInput = screen.getByLabelText('Giá tối đa', { selector: 'input[type="number"]' });
    fireEvent.change(maxInput, { target: { value: '' } });
    fireEvent.blur(maxInput);
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(router.push).toHaveBeenCalledWith('/cua-hang', { scroll: false });
  });

  it('does not push duplicate history entries when submitting the current search', () => {
    const search = parseCatalogSearch({ q: 'sazabi' });
    renderPage(
      <CatalogPage
        title="Cửa hàng"
        categories={CATEGORIES}
        choices={CHOICES}
        search={search}
        products={{ items: [productOf({ id: 1 })], page: 1, perPage: 12, total: 1 }}
      />,
    );

    fireEvent.submit(screen.getByRole('search'));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('keeps maxPrice across filter changes when filter choices could not be loaded', () => {
    const search = parseCatalogSearch({ maxPrice: '500000' });
    renderPage(
      <CatalogPage
        title="Cửa hàng"
        categories={CATEGORIES}
        choices={EMPTY_FILTER_CHOICES}
        search={search}
        products={{ items: [productOf({ id: 1 })], page: 1, perPage: 12, total: 1 }}
      />,
    );

    fireEvent.click(screen.getByLabelText('Đang có hàng'));
    expect(router.push).toHaveBeenCalledWith('/cua-hang?maxPrice=500000&inStock=true', { scroll: false });
  });

  it('loads the lead catalog product image eagerly at high priority and keeps the rest lazy', () => {
    renderPage(
      <CatalogPage
        title="Cửa hàng"
        categories={CATEGORIES}
        choices={CHOICES}
        search={parseCatalogSearch({})}
        products={{
          items: [productOf({ id: 1, name: 'Lead Kit' }), productOf({ id: 2, name: 'Second Kit' })],
          page: 1,
          perPage: 12,
          total: 2,
        }}
      />,
    );

    const lead = screen.getByRole('img', { name: 'Lead Kit' });
    const second = screen.getByRole('img', { name: 'Second Kit' });
    expect(lead).toHaveAttribute('loading', 'eager');
    expect(lead).toHaveAttribute('fetchpriority', 'high');
    expect(second).toHaveAttribute('loading', 'lazy');
  });

  it('says Pre-owned instead of 2hand in English catalog filters, chips and cards', () => {
    renderPage(
      <CatalogPage
        title="The collection"
        categories={CATEGORIES}
        choices={CHOICES}
        search={parseCatalogSearch({ condition: 'preowned' })}
        products={{
          items: [productOf({ id: 2, name: 'Used Kit', itemType: 'preowned', conditionPercent: 90 })],
          page: 1,
          perPage: 12,
          total: 1,
        }}
      />,
      'en',
    );

    expect(screen.getByRole('button', { name: 'Remove filter: Pre-owned' })).toBeInTheDocument();
    expect(screen.getByText('Pre-owned / 90%')).toBeInTheDocument();
    expect(screen.queryByText(/2hand/i)).toBeNull();
  });
});
