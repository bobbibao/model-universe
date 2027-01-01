import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import NoticesPage from '@/app/[locale]/account/notifications/page';
import WishlistPage from '@/app/[locale]/wishlist/page';
import { ShopProductCard } from '@/features/catalog/components/shop-product-card';
import {
  type Restock,
  type SavedProduct,
  SavedProductsProvider,
  useWishlist,
} from '@/features/saved/components/saved-products';
import { SessionProvider, useSession } from '@/features/session/components/session-provider';
import { toProductCardData } from '@/features/catalog/utils/product-card';
import { productOf } from './fake-shop-api';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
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
    ...{ listPriceVnd: 900_000, salePriceVnd: 900_000, discountPercent: 0, stock: 3, partnerId: null },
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
  <ShopProductCard product={toProductCardData(productOf({ id: 40, name: 'MG Zaku', stock: isSoldOut ? 0 : 3 }))} />
);
const paramsOf = { params: Promise.resolve({ locale: 'vi' }) };

const deferredResponse = () => {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

afterEach(() => {
  vi.unstubAllGlobals();
  router.push.mockReset();
  router.replace.mockReset();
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
      expect(screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' })).toBeEnabled();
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
      expect(screen.getByRole('button', { name: 'Nhận thông báo khi có hàng' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Nhận thông báo khi có hàng' }));
    expect(await screen.findByText('Mô hình vừa có hàng trở lại. Hãy tải lại trang để mua.')).toBeInTheDocument();
    expect(api.callsOf('PUT /api/v1/restocks/40')).toEqual([{ isActive: true }]);
  });

  it('offers to sign in and return to this page when saving answers 401', async () => {
    const api = open(card(false), {
      ...signedIn,
      'POST /api/v1/wishlist': { status: 401, body: { error: 'Expired', code: 'unauthorized' } },
    });
    await waitFor(() => {
      expect(api.callsOf(LIST)).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' }));
    expect(await screen.findByText('Phiên đăng nhập đã hết. Hãy đăng nhập lại.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Đăng nhập' })[0]!);
    expect(router.push).toHaveBeenCalledWith('/auth/signin?redirect=%2Fcua-hang');
  });

  it('explains a lost connection and retries session check instead of asking a guest to sign in', async () => {
    let isOffline = true;
    const api = open(card(false), {
      'GET /api/v1/auth/me': () => {
        if (isOffline) throw new TypeError('Failed to fetch');
        return { body: { user: ACCOUNT } };
      },
      [LIST]: { body: [] },
      [RESTOCKS]: { body: [] },
    });
    await waitFor(() => {
      expect(api.callsOf('GET /api/v1/auth/me')).toHaveLength(1);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' }));
    expect(await screen.findByText('Không kết nối được với shop. Hãy kiểm tra mạng rồi thử lại.')).toBeInTheDocument();
    isOffline = false;
    fireEvent.click(screen.getAllByRole('button', { name: 'Thử lại' })[0]!);
    await waitFor(() => {
      expect(api.callsOf('GET /api/v1/auth/me')).toHaveLength(2);
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  it('keeps restock button pending while session loads, retries on failed session, and links only confirmed guests', async () => {
    const first = deferredResponse();
    let meCalls = 0;
    vi.stubGlobal('fetch', (target: Request | string): Promise<Response> => {
      const { pathname } = new URL(typeof target === 'string' ? target : target.url);
      if (pathname === '/api/v1/auth/me') {
        meCalls += 1;
        if (meCalls === 1) return first.promise;
        return Promise.resolve(Response.json({ user: null }));
      }
      return Promise.resolve(Response.json([]));
    });
    renderPage(
      <SessionProvider>
        <SavedProductsProvider>{card(true)}</SavedProductsProvider>
        <ToastHost closeLabel="Đóng thông báo" />
      </SessionProvider>,
    );

    const loading = screen.getByRole('button', { name: 'Đang tải…' });
    expect(loading).toBeDisabled();
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('link', { name: 'Nhận thông báo khi có hàng' })).toBeNull();

    await act(async () => {
      first.resolve(Response.json({ error: 'Down', code: 'internal' }, { status: 503 }));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa thực hiện được. Vui lòng thử lại sau ít phút.');
    expect(screen.queryByRole('link', { name: 'Nhận thông báo khi có hàng' })).toBeNull();

    fireEvent.click(retry);
    const signIn = await screen.findByRole('link', { name: 'Nhận thông báo khi có hàng' });
    expect(signIn).toHaveAttribute('href', '/auth/signin?redirect=%2Fsan-pham%2Fproduct-40');
    expect(meCalls).toBe(2);
  });

  it('disables heart and restock toggles while lists load, and exposes list errors with retry on a card', async () => {
    const wishlistDeferred = deferredResponse();
    const restocksDeferred = deferredResponse();
    let wishlistCalls = 0;
    let restockCalls = 0;
    let writes = 0;
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit): Promise<Response> => {
      const request =
        typeof target === 'string' ? new Request(new URL(target, globalThis.location.href), init) : target;
      const { pathname } = new URL(request.url);
      if (pathname === '/api/v1/auth/me') return Promise.resolve(Response.json({ user: ACCOUNT }));
      if (pathname === '/api/v1/wishlist' && request.method === 'GET') {
        wishlistCalls += 1;
        return wishlistCalls === 1 ? wishlistDeferred.promise : Promise.resolve(Response.json([savedOf(4, 'MG Zaku')]));
      }
      if (pathname === '/api/v1/restocks' && request.method === 'GET') {
        restockCalls += 1;
        return restockCalls === 1 ? restocksDeferred.promise : Promise.resolve(Response.json([waitingFor(40)]));
      }
      writes += 1;
      return Promise.resolve(Response.json({}));
    });
    renderPage(
      <SessionProvider>
        <SavedProductsProvider>{card(true)}</SavedProductsProvider>
        <ToastHost closeLabel="Đóng thông báo" />
      </SessionProvider>,
    );

    await waitFor(() => {
      expect(wishlistCalls).toBe(1);
      expect(restockCalls).toBe(1);
    });
    const saveButton = screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' });
    const pendingRestock = screen.getByRole('button', { name: 'Đang tải…' });
    expect(saveButton).toBeDisabled();
    expect(pendingRestock).toBeDisabled();
    fireEvent.click(saveButton);
    fireEvent.click(pendingRestock);
    expect(writes).toBe(0);

    await act(async () => {
      wishlistDeferred.resolve(Response.json({ error: 'Down', code: 'internal' }, { status: 500 }));
      restocksDeferred.resolve(Response.json({ error: 'Down', code: 'internal' }, { status: 500 }));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });

    await waitFor(() => {
      expect(screen.getAllByRole('alert')).toHaveLength(2);
    });
    expect(saveButton).toBeDisabled();
    fireEvent.click(saveButton);
    expect(writes).toBe(0);

    for (const retry of screen.getAllByRole('button', { name: 'Thử lại' })) {
      fireEvent.click(retry);
    }
    expect(await screen.findByRole('button', { name: 'Bỏ MG Zaku khỏi yêu thích', pressed: true })).toBeEnabled();
    expect(await screen.findByRole('button', { name: 'Dừng thông báo này', pressed: true })).toBeEnabled();
    expect(writes).toBe(0);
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

  it('shows the member price for goods of the shop only', async () => {
    open(await WishlistPage(paramsOf), {
      ...signedIn,
      [LIST]: { body: [savedOf(1, 'Của shop'), savedOf(2, 'Của đối tác', { partnerId: 5 })] },
    });
    const cardOf = async (name: string) => (await screen.findByRole('heading', { name })).closest('article');
    expect(await cardOf('Của shop')).toHaveTextContent(/810\.000/);
    expect(await cardOf('Của đối tác')).not.toHaveTextContent(/810\.000/);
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

    expect(await screen.findByText('Tin đăng không khả dụng')).toBeInTheDocument();
    expect(screen.getByText('MG Zaku')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dừng thông báo này' }));
    expect(await screen.findByText('Đã dừng thông báo tồn kho.')).toBeInTheDocument();
    expect(api.callsOf('PUT /api/v1/restocks/40')).toEqual([{ isActive: false }]);
  });

  it('shows an error alert with retry when stock alerts fail to load', async () => {
    let shouldFail = true;
    open(await NoticesPage(paramsOf), {
      ...signedIn,
      'GET /api/v1/notifications': { body: { items: [], page: 1, perPage: 20, total: 0 } },
      [RESTOCKS]: () =>
        shouldFail ? { status: 500, body: { error: 'Down', code: 'internal' } } : { body: [waitingFor(40)] },
    });

    const sidebar = screen.getByRole('complementary');
    expect(
      await within(sidebar).findByText('Chưa tải được danh sách báo hàng có lại. Vui lòng thử lại.'),
    ).toBeInTheDocument();
    shouldFail = false;
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Thử lại' }));
    expect(await within(sidebar).findByText('MG Zaku')).toBeInTheDocument();
  });

  it('disables the wishlist retry button while reloading after a failure', async () => {
    let wishlistCalls = 0;
    let resolveSecond!: (response: Response) => void;
    const second = new Promise<Response>((resolve) => {
      resolveSecond = resolve;
    });
    vi.stubGlobal('fetch', (target: Request | string): Promise<Response> => {
      const { pathname } = new URL(typeof target === 'string' ? target : target.url);
      if (pathname === '/api/v1/auth/me') return Promise.resolve(Response.json({ user: ACCOUNT }));
      if (pathname === '/api/v1/restocks') return Promise.resolve(Response.json([]));
      if (pathname === '/api/v1/wishlist') {
        wishlistCalls += 1;
        if (wishlistCalls === 1)
          return Promise.resolve(Response.json({ error: 'Down', code: 'internal' }, { status: 500 }));
        return second;
      }
      return Promise.resolve(Response.json({}));
    });
    renderPage(
      <SessionProvider>
        <SavedProductsProvider>{await WishlistPage(paramsOf)}</SavedProductsProvider>
        <ToastHost closeLabel="Đóng thông báo" />
      </SessionProvider>,
    );

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    fireEvent.click(retry);
    const loading = await screen.findByRole('button', { name: 'Đang tải…' });
    expect(loading).toBeDisabled();
    fireEvent.click(loading);
    resolveSecond(Response.json([savedOf(1, 'RG Sazabi')]));
    expect(await screen.findByText('RG Sazabi')).toBeInTheDocument();
    expect(wishlistCalls).toBe(2);
  });

  it('reloads after a change while an older read is still running and ignores the older answer', async () => {
    const second = deferredResponse();
    const third = deferredResponse();
    let wishlistCalls = 0;
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit): Promise<Response> => {
      const request =
        typeof target === 'string' ? new Request(new URL(target, globalThis.location.href), init) : target;
      const { pathname } = new URL(request.url);
      if (pathname === '/api/v1/auth/me') return Promise.resolve(Response.json({ user: ACCOUNT }));
      if (pathname === '/api/v1/restocks') return Promise.resolve(Response.json([]));
      if (pathname === '/api/v1/wishlist' && request.method === 'POST')
        return Promise.resolve(Response.json({ id: 4, productId: 40 }));
      if (pathname === '/api/v1/wishlist' && request.method === 'GET') {
        wishlistCalls += 1;
        if (wishlistCalls === 1) return Promise.resolve(Response.json([]));
        return wishlistCalls === 2 ? second.promise : third.promise;
      }
      return Promise.resolve(Response.json({}));
    });
    const ReloadWishlist = () => {
      const { reload } = useWishlist();
      return (
        <button type="button" onClick={() => void reload()}>
          Tải lại yêu thích
        </button>
      );
    };
    renderPage(
      <SessionProvider>
        <SavedProductsProvider>
          <ReloadWishlist />
          {card(false)}
        </SavedProductsProvider>
        <ToastHost closeLabel="Đóng thông báo" />
      </SessionProvider>,
    );

    const saveButton = screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' });
    await waitFor(() => {
      expect(saveButton).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại yêu thích' }));
    await waitFor(() => {
      expect(wishlistCalls).toBe(2);
    });
    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(wishlistCalls).toBe(3);
    });
    expect(saveButton).toBeDisabled();

    third.resolve(Response.json([savedOf(4, 'MG Zaku')]));
    const saved = await screen.findByRole('button', { name: 'Bỏ MG Zaku khỏi yêu thích', pressed: true });
    await waitFor(() => {
      expect(saved).toBeEnabled();
    });

    await act(async () => {
      second.resolve(Response.json([]));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });
    expect(screen.getByRole('button', { name: 'Bỏ MG Zaku khỏi yêu thích', pressed: true })).toBeInTheDocument();
  });

  it('ignores a late 401 from an earlier read or mutation after switching accounts', async () => {
    const firstRead = deferredResponse();
    const secondRead = deferredResponse();
    const firstWrite = deferredResponse();
    let wishlistGets = 0;
    let mode: 'read' | 'write' = 'read';
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit): Promise<Response> => {
      const request =
        typeof target === 'string' ? new Request(new URL(target, globalThis.location.href), init) : target;
      const { pathname } = new URL(request.url);
      if (pathname === '/api/v1/auth/me') return Promise.resolve(Response.json({ user: ACCOUNT }));
      if (pathname === '/api/v1/restocks') return Promise.resolve(Response.json([]));
      if (pathname === '/api/v1/wishlist' && request.method === 'POST') return firstWrite.promise;
      if (pathname === '/api/v1/wishlist' && request.method === 'GET') {
        wishlistGets += 1;
        if (mode === 'read') return wishlistGets === 1 ? firstRead.promise : secondRead.promise;
        return Promise.resolve(Response.json(wishlistGets === 3 ? [] : [savedOf(2, 'HG Barbatos')]));
      }
      return Promise.resolve(Response.json({}));
    });
    const AccountControls = () => {
      const { account, setAccount } = useSession();
      return (
        <div>
          <span data-testid="active-account">{account ? String(account.id) : 'guest'}</span>
          <button
            type="button"
            onClick={() => {
              setAccount({ ...ACCOUNT, id: 8, email: 'khach2@shop.example' });
            }}
          >
            Đổi tài khoản
          </button>
        </div>
      );
    };
    const firstView = renderPage(
      <SessionProvider>
        <AccountControls />
        <SavedProductsProvider>{await WishlistPage(paramsOf)}</SavedProductsProvider>
        <ToastHost closeLabel="Đóng thông báo" />
      </SessionProvider>,
    );

    await waitFor(() => {
      expect(wishlistGets).toBe(1);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đổi tài khoản' }));
    await waitFor(() => {
      expect(wishlistGets).toBe(2);
    });
    secondRead.resolve(Response.json([savedOf(2, 'HG Barbatos')]));
    expect(await screen.findByText('HG Barbatos')).toBeInTheDocument();

    await act(async () => {
      firstRead.resolve(Response.json({ error: 'Expired', code: 'unauthorized' }, { status: 401 }));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });
    expect(screen.getByTestId('active-account')).toHaveTextContent('8');
    expect(screen.getByText('HG Barbatos')).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
    firstView.unmount();

    mode = 'write';
    renderPage(
      <SessionProvider>
        <AccountControls />
        <SavedProductsProvider>{card(false)}</SavedProductsProvider>
        <ToastHost closeLabel="Đóng thông báo" />
      </SessionProvider>,
    );
    const saveButton = screen.getByRole('button', { name: 'Lưu MG Zaku vào yêu thích' });
    await waitFor(() => {
      expect(saveButton).toBeEnabled();
    });
    fireEvent.click(saveButton);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi tài khoản' }));
    await waitFor(() => {
      expect(screen.getByTestId('active-account')).toHaveTextContent('8');
    });
    const getsAfterSwitch = wishlistGets;

    await act(async () => {
      firstWrite.resolve(Response.json({ error: 'Expired', code: 'unauthorized' }, { status: 401 }));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });
    expect(screen.getByTestId('active-account')).toHaveTextContent('8');
    expect(screen.queryByText('Phiên đăng nhập đã hết. Hãy đăng nhập lại.')).toBeNull();
    expect(wishlistGets).toBe(getsAfterSwitch);
  });

  it('loads the new account when the owner changes during a read and ignores the previous owner answer', async () => {
    const first = deferredResponse();
    const second = deferredResponse();
    let wishlistCalls = 0;
    vi.stubGlobal('fetch', (target: Request | string): Promise<Response> => {
      const { pathname } = new URL(typeof target === 'string' ? target : target.url);
      if (pathname === '/api/v1/auth/me') return Promise.resolve(Response.json({ user: ACCOUNT }));
      if (pathname === '/api/v1/restocks') return Promise.resolve(Response.json([]));
      if (pathname === '/api/v1/wishlist') {
        wishlistCalls += 1;
        return wishlistCalls === 1 ? first.promise : second.promise;
      }
      return Promise.resolve(Response.json({}));
    });
    const SwitchAccount = () => {
      const { setAccount } = useSession();
      return (
        <button
          type="button"
          onClick={() => {
            setAccount({ ...ACCOUNT, id: 8, email: 'khach2@shop.example' });
          }}
        >
          Đổi tài khoản
        </button>
      );
    };
    renderPage(
      <SessionProvider>
        <SwitchAccount />
        <SavedProductsProvider>{await WishlistPage(paramsOf)}</SavedProductsProvider>
        <ToastHost closeLabel="Đóng thông báo" />
      </SessionProvider>,
    );

    await waitFor(() => {
      expect(wishlistCalls).toBe(1);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đổi tài khoản' }));
    await waitFor(() => {
      expect(wishlistCalls).toBe(2);
    });

    second.resolve(Response.json([savedOf(2, 'HG Barbatos')]));
    expect(await screen.findByText('HG Barbatos')).toBeInTheDocument();

    await act(async () => {
      first.resolve(Response.json([savedOf(1, 'RG Sazabi')]));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });
    expect(screen.getByText('HG Barbatos')).toBeInTheDocument();
    expect(screen.queryByText('RG Sazabi')).toBeNull();
    expect(screen.queryByLabelText('Đang tải…')).toBeNull();
  });

  it('shows an offline error with retry instead of hanging on skeleton when session check fails', async () => {
    let isOffline = true;
    open(await WishlistPage(paramsOf), {
      'GET /api/v1/auth/me': () => {
        if (isOffline) throw new TypeError('Failed to fetch');
        return { body: { user: ACCOUNT } };
      },
      [LIST]: { body: [savedOf(1, 'RG Sazabi')] },
      [RESTOCKS]: { body: [] },
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không kết nối được với shop. Hãy kiểm tra mạng rồi thử lại.');
    isOffline = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('RG Sazabi')).toBeInTheDocument();
  });

  it('redirects to sign in and back to /wishlist when loading saved models answers 401', async () => {
    open(await WishlistPage(paramsOf), {
      'GET /api/v1/auth/me': { body: { user: ACCOUNT } },
      [LIST]: { status: 401, body: { error: 'Expired', code: 'unauthorized' } },
      [RESTOCKS]: { body: [] },
    });
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/auth/signin?redirect=%2Fwishlist');
    });
  });
});
