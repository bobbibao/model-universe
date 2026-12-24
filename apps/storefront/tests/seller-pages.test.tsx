import { screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SellerPage from '@/app/[locale]/sellers/[id]/page';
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
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/sellers/3',
  useRouter: () => ({ push: vi.fn() }),
  Link: ({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { readonly children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const paramsOf = (id: string) => Promise.resolve({ locale: 'vi', id });

describe('the page of a seller', () => {
  const sellerPage = (id: string) => SellerPage({ params: paramsOf(id), searchParams: Promise.resolve({}) });

  it('shows what the partner sells, and what the shop has checked', async () => {
    const api = stubShopApi();
    renderPage(await sellerPage('4'));

    screen.getByRole('heading', { level: 1, name: 'Gian hàng đối tác' });
    screen.getByText(/^Danh tính và tài khoản nhận tiền đã được/);
    expect(screen.getAllByRole('link', { name: /MG RX-78-2/ }).length).toBeGreaterThan(0);
    expect(api.askedFor()).toEqual(['products?partnerId=4&page=1&perPage=12']);
  });

  it('claims nothing about a seller without goods', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ items: [], page: 1, perPage: 12, total: 0 })));
    renderPage(await sellerPage('99'));

    screen.getByText('Đối tác chưa có mô hình đang được công khai.');
    expect(screen.queryByText(/^Danh tính và tài khoản nhận tiền đã được/)).toBeNull();
  });

  it('is not found under an address that is no number', async () => {
    stubShopApi();
    await expect(sellerPage('abc')).rejects.toThrow('404');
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
