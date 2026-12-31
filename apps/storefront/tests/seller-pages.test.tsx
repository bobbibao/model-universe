import { screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SellerPage, { generateMetadata as sellerMetadata } from '@/app/[locale]/sellers/[id]/page';
import OldProductPage from '@/app/[locale]/shop/product/[id]/page';
import { RX_78, RX_78_USED, stubShopApi } from './fake-shop-api';
import { renderPage } from './render-page';

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404');
  },
  permanentRedirect: (path: string) => {
    throw new Error(`308 ${path}`);
  },
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/sellers/3',
  useRouter: () => router,
  Link: ({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { readonly children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  router.push.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const paramsOf = (id: string) => Promise.resolve({ locale: 'vi', id });

describe('the page of a seller', () => {
  const sellerPage = (id: string, searchParams: Record<string, string> = {}) =>
    SellerPage({ params: paramsOf(id), searchParams: Promise.resolve(searchParams) });

  it('shows what the partner sells, and what the shop has checked', async () => {
    const api = stubShopApi();
    renderPage(await sellerPage('4'));

    screen.getByRole('heading', { level: 1, name: 'Kệ Gundam An' });
    screen.getByText(/^Danh tính và tài khoản nhận tiền đã được/);
    expect(screen.getAllByRole('link', { name: /MG RX-78-2/ }).length).toBeGreaterThan(0);
    expect(api.askedFor()).toEqual(['sellers/4', 'products?partnerId=4&page=1&perPage=12']);
  });

  it('is not found for a partner the shop has not verified', async () => {
    stubShopApi();
    await expect(sellerPage('99')).rejects.toThrow('404');
  });

  it('offers a way back to page 1 when the requested seller page is past the end', async () => {
    stubShopApi();
    renderPage(await sellerPage('4', { page: '5' }));

    expect(screen.getByText('Trang này không còn mô hình nào.')).toBeInTheDocument();
    expect(screen.queryByText('Đối tác chưa có mô hình đang được công khai.')).toBeNull();
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.click(screen.getByRole('button', { name: 'Trước' }));
    expect(router.push).toHaveBeenCalledWith('/sellers/4', { scroll: false });
  });

  it('is not found under an address that is no number', async () => {
    stubShopApi();
    await expect(sellerPage('abc')).rejects.toThrow('404');
  });

  it('gives each seller its own title, description and share metadata while staying noindex', async () => {
    stubShopApi();
    const meta = await sellerMetadata({ params: paramsOf('4') });
    expect(meta.title).toBe('Kệ Gundam An – Gian hàng đối tác');
    expect(meta.description).toContain('Kệ Gundam An');
    expect(meta.alternates?.canonical).toBe('https://shop.example/vi/sellers/4');
    expect(meta.openGraph?.images).toBeDefined();
    expect(meta.robots).toEqual({ index: false, follow: false });
    await expect(sellerMetadata({ params: paramsOf('99') })).rejects.toThrow('404');
    await expect(sellerMetadata({ params: paramsOf('abc') })).rejects.toThrow('404');
  });
});

describe('the old address of a product', () => {
  const openOld = (id: number) => OldProductPage({ params: paramsOf(String(id)) });

  it('leads to the page of the model, with the same condition chosen', async () => {
    stubShopApi();
    await expect(openOld(RX_78.id)).rejects.toThrow(/308 \/vi\/san-pham\/[\w-]+$/);
    await expect(openOld(RX_78_USED.id)).rejects.toThrow('?tinh-trang=11');
  });

  it('is not found for a product the shop does not know', async () => {
    stubShopApi();
    await expect(openOld(999)).rejects.toThrow('404');
  });
});
