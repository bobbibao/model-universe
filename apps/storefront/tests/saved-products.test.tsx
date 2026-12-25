import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/toast';
import NoticesPage from '@/app/[locale]/account/notifications/page';
import WishlistPage from '@/app/[locale]/wishlist/page';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import { type Restock, type SavedProduct, SavedProductsProvider } from '@/features/saved/islands/saved-products.island';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { toProductCardData } from '@/features/catalog/product-card';
import { productOf } from './fake-shop-api';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn() }));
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

const LIST = 'GET /api/v1/wishlist';
const RESTOCKS = 'GET /api/v1/restocks';
const signedIn = { 'GET /api/v1/auth/me': { body: { user: ACCOUNT } }, [LIST]: { body: [] }, [RESTOCKS]: { body: [] } };

const savedOf = (id: number, name: string, values: Partial<SavedProduct['product']> = {}): SavedProduct => ({
  id,
  productId: id * 10,
  createdAt: '2026-12-24T03:00:00.000Z',
  isAvailable: true,
  product: {
    ...{ slug: `kit-${String(id)}`, name, brandName: 'Bandai', imageUrl: '/kit.webp' },
    ...{ listPriceVnd: 900_000, salePriceVnd: 900_000, discountPercent: 0, stock: 3 },
    ...values,
  },
});
const waitingFor = (productId: number, values: Partial<Restock> = {}): Restock => ({
  productId,
  isActive: true,
  notifiedAt: null,
  product: { slug: 'zaku', name: 'MG Zaku', stock: 0 },
  ...values,
});

const open = (page: ReactNode, answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const api = fakeVisitorApi(answers);
  renderPage(
    <SessionProvider>
      <SavedProductsProvider>{page}</SavedProductsProvider>
      <ToastHost closeLabel="Đóng thông báo" />
    </SessionProvider>,
  );
  return api;
};
const card = (isSoldOut: boolean) => (
  <ShopProductCardIsland
    product={toProductCardData(productOf({ id: 40, name: 'MG Zaku', stock: isSoldOut ? 0 : 3 }))}
  />
);
const paramsOf = { params: Promise.resolve({ locale: 'vi' }) };

afterEach(() => {
  vi.unstubAllGlobals();
  router.push.mockReset();
  localStorage.clear();
});

describe('saving a product', () => {
  it('fills the heart once the shop has it, and empties it again', async () => {
    let list: readonly SavedProduct[] = [];
    const api = open(card(false), {
      ...signedIn,
      [LIST]: () => ({ body: list }),
      'POST /api/v1/wishlist': () => {
        list = [savedOf(4, 'MG Zaku')];
        return { body: { id: 4, productId: 40 } };
      },
      'DELETE /api/v1/wishlist/4': () => {
        list = [];
        return {};
      },
    });
    await waitFor(() => {
      expect(api.callsOf(LIST)).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' }));
    const saved = await screen.findByRole('button', { name: 'Bỏ MG Zaku khỏi yêu thích', pressed: true });
    expect(api.callsOf('POST /api/v1/wishlist')).toEqual([{ productId: 40 }]);
    await waitFor(() => {
      expect(saved).toBeEnabled();
    });
    fireEvent.click(saved);
    expect(
      await screen.findByRole('button', { name: 'Lưu MG Zaku vào yêu thích', pressed: false }),
    ).toBeInTheDocument();
  });

  it('asks a guest to sign in and to come back', async () => {
    const api = open(card(false), { 'GET /api/v1/auth/me': { body: { user: null } } });
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' }));
      expect(screen.getAllByText('Đăng nhập để lưu mô hình').length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Đăng nhập' })[0]!);
    expect(router.push).toHaveBeenCalledWith('/auth/signin?redirect=%2Fcua-hang');
    expect(api.callsOf(LIST)).toHaveLength(0);
  });

  it('says why the shop does not take an alert', async () => {
    const api = open(card(true), {
      ...signedIn,
      'PUT /api/v1/restocks/40': refusal(409, 'RESTOCK_AVAILABLE'),
    });
    await waitFor(() => {
      expect(api.callsOf(RESTOCKS)).toHaveLength(1);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Nhận thông báo khi có hàng' }));
    expect(await screen.findByText('Mô hình vừa có hàng trở lại. Hãy tải lại trang để mua.')).toBeInTheDocument();
    expect(api.callsOf('PUT /api/v1/restocks/40')).toEqual([{ isActive: true }]);
  });
});

describe('the pages of saved products', () => {
  it('moves one into the bag, and offers no bag for what is sold out or gone', async () => {
    let list = [
      savedOf(1, 'RG Sazabi', { salePriceVnd: 810_000, discountPercent: 10 }),
      savedOf(2, 'HG Barbatos', { stock: 0 }),
      { ...savedOf(3, 'PG Unleashed'), isAvailable: false },
    ];
    open(await WishlistPage(paramsOf), {
      ...signedIn,
      [LIST]: () => ({ body: list }),
      'DELETE /api/v1/wishlist/1': () => {
        list = list.slice(1);
        return {};
      },
    });

    expect(await screen.findByText('3 mô hình đã lưu')).toBeInTheDocument();
    const cardOf = (name: string) => within(screen.getByRole('heading', { name }).closest('article')!);
    expect(cardOf('HG Barbatos').getByRole('button', { name: 'Nhận thông báo khi có hàng' })).toBeInTheDocument();
    expect(cardOf('PG Unleashed').getAllByText('Ngừng kinh doanh').length).toBeGreaterThan(0);
    expect(cardOf('PG Unleashed').queryByRole('link')).toBeNull();
    const moves = screen.getAllByRole('button', { name: 'Chuyển vào giỏ' });
    expect(moves).toHaveLength(2);
    expect(cardOf('PG Unleashed').getByRole('button', { name: 'Chuyển vào giỏ' })).toBeDisabled();

    fireEvent.click(cardOf('RG Sazabi').getByRole('button', { name: 'Chuyển vào giỏ' }));
    expect(await screen.findByText('2 mô hình đã lưu')).toBeInTheDocument();
    expect(localStorage.getItem('cart')).toBe('[{"productId":10,"quantity":1}]');
  });

  it('lists the stock alerts below the notices and stops one', async () => {
    let list = [
      waitingFor(40),
      waitingFor(50, { isActive: false, notifiedAt: '2026-12-24T03:00:00.000Z', product: null }),
    ];
    const api = open(await NoticesPage(paramsOf), {
      ...signedIn,
      'GET /api/v1/notifications': { body: { items: [], page: 1, perPage: 20, total: 0 } },
      [RESTOCKS]: () => ({ body: list }),
      'PUT /api/v1/restocks/40': () => {
        list = [waitingFor(40, { isActive: false }), ...list.slice(1)];
        return { body: { productId: 40, isActive: false } };
      },
    });

    expect(await screen.findByText('Mô hình không còn bán')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'MG Zaku' })).toHaveAttribute('href', '/shop/product/40');
    fireEvent.click(screen.getByRole('button', { name: 'Tắt báo: MG Zaku' }));
    expect(await screen.findByText('Đã dừng thông báo tồn kho.')).toBeInTheDocument();
    expect(api.callsOf('PUT /api/v1/restocks/40')).toEqual([{ isActive: false }]);
  });
});
