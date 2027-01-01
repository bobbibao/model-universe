import { act, fireEvent, screen, within } from '@testing-library/react';
import { type AnchorHTMLAttributes, createRef, type ReactNode, startTransition } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import { ProductImage } from '@/components/product/product-image';
import ProductPage, { generateMetadata } from '@/app/[locale]/san-pham/[slug]/page';
import { ProductDock } from '@/features/catalog/components/product-dock';
import { ProductHold } from '@/features/catalog/components/product-hold';
import { ProductPurchase } from '@/features/catalog/components/product-purchase';
import { ProductDetailPage } from '@/features/catalog/pages/product-detail-page';
import { shortConditionLabel, toProductCardData } from '@/features/catalog/utils/product-card';
import { SavedProductsProvider } from '@/features/saved/components/saved-products';
import { SessionProvider } from '@/features/session/components/session-provider';
import { PageTexts } from '@/i18n/page-texts';
import { ShopProductCard } from '@/features/catalog/components/shop-product-card';
import { productOf, stubShopApi } from './fake-shop-api';
import { readProductSchema, renderPage } from './render-page';
import { ACCOUNT } from './visitor-api';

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
  usePathname: () => '/san-pham/mg-rx-78-2-new',
  useRouter: () => router,
  Link: ({
    href,
    children,
    scroll,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { readonly scroll?: boolean; readonly children: ReactNode }) => (
    <a href={href} data-scroll={scroll} {...rest}>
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

const propsOf = (slug: string, searchParams = {}) => ({
  params: Promise.resolve({ locale: 'vi', slug }),
  searchParams: Promise.resolve(searchParams),
});

const renderProduct = (page: ReactNode) => act(async () => renderPage(await page));

describe('the page of a product', () => {
  it('offers every condition of the model at one address', async () => {
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', (request: Request) =>
      new URL(request.url).pathname === '/api/v1/auth/me'
        ? Promise.resolve(Response.json({ user: null }))
        : baseFetch(request),
    );
    const { container } = await renderProduct(
      <SessionProvider>{await ProductPage(propsOf('mg-rx-78-2-new', { 'tinh-trang': '11' }))}</SessionProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeNull();
    expect(await screen.findByRole('link', { name: 'Nhận thông báo khi có hàng' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=%2Fsan-pham%2Fmg-rx-78-2-new%3Ftinh-trang%3D11',
    );
    expect(screen.getByText('Mô hình này hiện đang tạm hết hàng')).toBeInTheDocument();
    expect(screen.getByText('Beam saber')).toBeInTheDocument();
    const conditions = screen.getAllByRole('radio');
    expect(conditions.map((radio) => radio.getAttribute('value'))).toEqual(['10', '11']);
    expect(conditions[1]).toBeChecked();
    fireEvent.click(conditions[0]!);
    expect(router.push).toHaveBeenCalledWith('/san-pham/mg-rx-78-2-new', { scroll: false });
    const product = readProductSchema(container);
    expect(product.offers).toMatchObject([
      {
        price: 1_000_000,
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
      },
      {
        url: 'https://shop.example/vi/san-pham/mg-rx-78-2-new?tinh-trang=11',
        price: 700_000,
        availability: 'https://schema.org/OutOfStock',
        itemCondition: 'https://schema.org/DamagedCondition',
      },
    ]);
  });

  it('puts the chosen condition into the bag, but no more than the shop has', async () => {
    await renderProduct(
      <>
        {await ProductPage(propsOf('mg-rx-78-2-new'))}
        <ToastHost closeLabel="Đóng thông báo" />
      </>,
    );
    const add = screen.getByRole('button', { name: 'Thêm vào giỏ hàng' });
    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng' }));
    fireEvent.click(add);
    expect(await screen.findByRole('link', { name: 'Xem giỏ hàng →' })).toHaveAttribute('href', '/cart');
    fireEvent.click(add);
    expect(await screen.findByText('Có thể thêm tối đa 1 sản phẩm nữa.')).toBeInTheDocument();
    expect(localStorage.getItem('cart')).toBe('[{"productId":10,"quantity":2}]');

    fireEvent.click(screen.getByRole('button', { name: 'Giảm số lượng' }));
    fireEvent.click(add);
    fireEvent.click(add);
    expect(await screen.findByText('Giỏ đã đạt số lượng tồn kho hiện có.')).toBeInTheDocument();
    expect(localStorage.getItem('cart')).toBe('[{"productId":10,"quantity":3}]');
    localStorage.clear();
  });

  it('says what comes with the purchase, and what to do with a model one has already', async () => {
    await renderProduct(ProductPage(propsOf('mg-rx-78-2-new')));
    expect(screen.getByText(/^Miễn phí vận chuyển tới 30\.000/)).toBeInTheDocument();
    // A member pays 10% less, so the points are for that.
    expect(screen.getByText(/^Giá thành viên 900\.000/)).toBeInTheDocument();
    expect(screen.getByText('Tích 22 điểm')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cầm cố' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=%2Fservices%2Fpawn%3Fmau%3D10',
    );
    expect(screen.getByText('Chưa lắp ráp')).toBeInTheDocument();
    // The assistant is off unless the shop turns it on.
    expect(screen.queryByRole('button', { name: 'Hỏi trợ lý về mô hình này' })).not.toBeInTheDocument();
  });

  it('leads back to the way to buy once it is out of sight', () => {
    let see: (isIntersecting: boolean) => void = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(callback: (entries: readonly Pick<IntersectionObserverEntry, 'isIntersecting'>[]) => void) {
          see = (isIntersecting) => {
            callback([{ isIntersecting }]);
          };
        }
      },
    );
    const place = createRef<HTMLDivElement>();
    renderPage(
      <>
        <div ref={place} role="group" tabIndex={-1} />
        <ProductDock name="MG RX-78-2" condition="New" price="900.000 ₫" isInStock place={place} />
      </>,
    );
    const purchase = screen.getByRole('group');
    const scrollIntoView = vi.fn();
    purchase.scrollIntoView = scrollIntoView;
    expect(screen.queryByRole('button', { name: /^Chọn & mua/ })).not.toBeInTheDocument();

    act(() => {
      see(false);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Chọn & mua/ }));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(purchase).toHaveFocus();
    act(() => {
      see(true);
    });
    expect(screen.queryByRole('button', { name: /^Chọn & mua/ })).not.toBeInTheDocument();
  });

  it('focuses the signed-in restock button from the dock on a sold-out product', () => {
    let see: (isIntersecting: boolean) => void = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(callback: (entries: readonly Pick<IntersectionObserverEntry, 'isIntersecting'>[]) => void) {
          see = (isIntersecting) => {
            callback([{ isIntersecting }]);
          };
        }
      },
    );
    const place = createRef<HTMLDivElement>();
    renderPage(
      <>
        <div ref={place} tabIndex={-1}>
          <div className="product-purchase-actions is-restock">
            <div className="restock-action">
              <button type="button">Nhận thông báo khi có hàng</button>
            </div>
          </div>
        </div>
        <ProductDock name="MG RX-78-2" condition="2hand" price="700.000 ₫" isInStock={false} place={place} />
      </>,
    );
    place.current!.scrollIntoView = vi.fn();
    act(() => {
      see(false);
    });
    const dockButtons = screen.getAllByRole('button', { name: 'Nhận thông báo khi có hàng' });
    fireEvent.click(dockButtons[1]!);
    expect(dockButtons[0]).toHaveFocus();
  });

  it('reads the seller link from the selected unit and falls back on blank image URLs', () => {
    const listing = productOf({ id: 10, partnerId: null });
    const partnerUnit = { ...productOf({ id: 10, partnerId: 4 }), href: '/san-pham/mg-rx-78-2' };
    renderPage(
      <PageTexts locale="vi" namespaces={['experience', 'recommendations', 'sellerStore']}>
        <ProductDetailPage
          locale="vi"
          listingId={10}
          product={{
            ...listing,
            description: null,
            descriptionEn: null,
            descriptionVi: null,
            weight: null,
            dimensions: null,
          }}
          units={[partnerUnit]}
          related={[]}
        />
        <ProductImage src="   " alt="Blank picture" />
      </PageTexts>,
    );

    expect(screen.getByRole('link', { name: 'Xem gian hàng đối tác' })).toHaveAttribute('href', '/sellers/4');
    // The bag refuses goods of a partner, so the page does not offer it.
    expect(screen.queryByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeNull();
    const ask = screen.getByRole('link', { name: 'Nhắn shop để đặt' });
    expect(ask.getAttribute('href')).toMatch(/^https:\/\/m\.me\/.+MG%20RX-78-2/);
    expect(screen.getByRole('img', { name: 'Blank picture' }).getAttribute('src')).toMatch(
      /\/images\/store\/product-placeholder\.svg$/,
    );
  });

  it('names the first condition as the canonical address', async () => {
    const metadata = await generateMetadata(propsOf('mg-rx-78-2-2hand'));
    expect(metadata.alternates?.canonical).toBe('https://shop.example/vi/san-pham/mg-rx-78-2-new');
  });

  it.each([
    ['an id', '10', '308 /vi/san-pham/mg-rx-78-2-new'],
    ['a renamed product', 'ao-bing', '308 /vi/san-pham/motor-nuclear-ao-bing'],
    ['what was never sold', 'something-else', '404'],
  ])('answers %s', async (_, slug, answer) => {
    await expect(generateMetadata(propsOf(slug))).rejects.toThrow(answer);
  });

  it('keeps structured data aligned with displayed price, discount end date, rating and valid images', async () => {
    const unit = productOf({
      id: 50,
      slug: 'sazabi-ver-ka',
      name: 'MG Sazabi Ver.Ka',
      imageUrl: '   ',
      images: ['/uploads/sazabi.webp'],
      listPriceVnd: 2_000_000,
      salePriceVnd: 2_000_000,
      discountPercent: 0,
      rating: 0,
      reviewCount: 2,
    });
    const saleUnit = productOf({
      id: 51,
      slug: 'sazabi-ver-ka-sale',
      name: 'MG Sazabi Ver.Ka',
      imageUrl: '   ',
      images: [],
      listPriceVnd: 2_000_000,
      salePriceVnd: 1_600_000,
      discountPercent: 20,
      discountEndsAt: '2027-01-15T12:00:00.000Z',
      rating: 4.666,
      reviewCount: 3,
    });
    vi.stubGlobal('fetch', (request: Request) => {
      const { pathname } = new URL(request.url);
      if (pathname.endsWith('/reviews'))
        return Promise.resolve(
          Response.json({ items: [], page: 1, perPage: 5, total: 0, ratingCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }),
        );
      if (pathname.endsWith('/related')) return Promise.resolve(Response.json([]));
      const chosen = pathname.endsWith('/sazabi-ver-ka-sale') ? saleUnit : unit;
      return Promise.resolve(
        Response.json({
          ...chosen,
          description: 'Kit',
          descriptionEn: null,
          descriptionVi: null,
          weight: null,
          dimensions: null,
          products: [chosen],
        }),
      );
    });

    const meta = await generateMetadata(propsOf('sazabi-ver-ka'));
    expect(meta.openGraph?.images).toEqual([
      { url: 'https://shop.example/uploads/sazabi.webp', alt: 'MG Sazabi Ver.Ka' },
    ]);
    expect(meta.description).toContain('2.000.000');

    const { container: c1 } = await renderProduct(ProductPage(propsOf('sazabi-ver-ka')));
    const schema1 = readProductSchema(c1);
    expect(schema1.image).toEqual(['https://shop.example/uploads/sazabi.webp']);
    expect(schema1.aggregateRating).toBeUndefined();
    expect(schema1.offers).toMatchObject([{ price: 2_000_000, priceValidUntil: '2027-12-31' }]);

    const { container: c2 } = await renderProduct(ProductPage(propsOf('sazabi-ver-ka-sale')));
    const schema2 = readProductSchema(c2);
    expect(schema2.image).toEqual([expect.stringMatching(/^https:\/\/shop\.example\/images\/store\/og-cover\.jpg/)]);
    expect(schema2.aggregateRating).toMatchObject({ ratingValue: 4.7, reviewCount: 3 });
    expect(schema2.offers).toMatchObject([{ price: 1_600_000, priceValidUntil: '2027-01-15' }]);
  });

  it('offers the product before the gifts arrive', async () => {
    const baseFetch = globalThis.fetch;
    let sendGifts!: (response: Response) => void;
    const gifts = new Promise<Response>((resolve) => {
      sendGifts = resolve;
    });
    vi.stubGlobal('fetch', (request: Request) =>
      new URL(request.url).pathname === '/api/v1/gifts' ? gifts : baseFetch(request),
    );

    await renderProduct(ProductPage(propsOf('mg-rx-78-2-new')));
    expect(screen.getByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeEnabled();
    expect(screen.queryByRole('region', { name: 'Quà tặng kèm' })).toBeNull();
    sendGifts(Response.json([{ id: 1, name: 'Sticker', imageUrl: null, minOrderVnd: 0, isPerItem: false }]));
    expect(await screen.findByText('Sticker')).toBeInTheDocument();
  });

  it('shows server gifts with minimum order amount and per-item notes on the product page', async () => {
    const baseFetch = globalThis.fetch;
    const requestedGifts: string[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname === '/api/v1/gifts') {
        requestedGifts.push(url.search);
        return Promise.resolve(
          Response.json([
            {
              id: 1,
              name: 'Móc khóa Gundam',
              imageUrl: '/uploads/keychain.webp',
              minOrderVnd: 500_000,
              isPerItem: false,
            },
            { id: 2, name: 'Bộ sticker RX-78', imageUrl: null, minOrderVnd: 0, isPerItem: true },
          ]),
        );
      }
      return baseFetch(request);
    });

    await renderProduct(ProductPage(propsOf('mg-rx-78-2-new')));
    expect(requestedGifts).toEqual(['?productId=10']);
    const region = await screen.findByRole('region', { name: 'Quà tặng kèm' });
    expect(within(region).getByText('Móc khóa Gundam')).toBeInTheDocument();
    expect(within(region).getByText('cho đơn từ 500.000 ₫')).toBeInTheDocument();
    expect(within(region).getByRole('img', { name: 'Móc khóa Gundam' })).toBeInTheDocument();
    expect(within(region).getByText('Bộ sticker RX-78')).toBeInTheDocument();
    expect(within(region).getByText('mỗi sản phẩm một quà')).toBeInTheDocument();
    expect(region.querySelectorAll('.included-gift-thumb.is-fallback svg')).toHaveLength(1);

    let finishNavigation!: () => void;
    const navigation = new Promise<void>((resolve) => {
      finishNavigation = resolve;
    });
    router.push.mockImplementationOnce(() => {
      startTransition(() => navigation);
    });
    fireEvent.click(screen.getAllByRole('radio')[1]!);
    try {
      expect(screen.getAllByRole('radio')[1]).toBeChecked();
      expect(screen.queryByRole('region', { name: 'Quà tặng kèm' })).toBeNull();
    } finally {
      await act(() => {
        finishNavigation();
        return navigation;
      });
    }
  });

  it('renders the product page normally without gifts when the gifts request fails', async () => {
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname === '/api/v1/gifts') {
        return Promise.resolve(Response.json({ error: 'Down.', code: 'unavailable' }, { status: 503 }));
      }
      return baseFetch(request);
    });

    await renderProduct(ProductPage(propsOf('mg-rx-78-2-new')));
    expect(screen.getByRole('heading', { level: 1, name: 'MG RX-78-2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Quà tặng kèm' })).not.toBeInTheDocument();
  });

  it('shows a retryable connection error instead of redirecting to sign-in when holding after a failed session check', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', () => {
      calls += 1;
      return Promise.reject(new TypeError('Failed to fetch'));
    });
    router.push.mockReset();
    renderPage(
      <SessionProvider>
        <ProductHold unit={productOf({ id: 10, isHoldable: true })} quantity={1} path="/san-pham/mg-rx-78-2-new" />
      </SessionProvider>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('button', { name: /Đặt cọc giữ hàng/ }));
    expect(await screen.findByText('Không kết nối được với shop. Hãy kiểm tra mạng rồi thử lại.')).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Thử lại' })[0]!);
    await act(async () => {
      await Promise.resolve();
    });
    expect(calls).toBeGreaterThanOrEqual(2);
  });

  it('disables the product page save toggle when wishlist fails to load and recovers on retry', async () => {
    let shouldFail = true;
    let writes = 0;
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit): Promise<Response> => {
      const request =
        typeof target === 'string' ? new Request(new URL(target, globalThis.location.href), init) : target;
      const { pathname } = new URL(request.url);
      if (pathname === '/api/v1/auth/me') return Promise.resolve(Response.json({ user: ACCOUNT }));
      if (pathname === '/api/v1/restocks') return Promise.resolve(Response.json([]));
      if (pathname === '/api/v1/wishlist' && request.method === 'GET') {
        if (shouldFail) return Promise.reject(new TypeError('Failed to fetch'));
        return Promise.resolve(
          Response.json([
            {
              id: 1,
              productId: 10,
              createdAt: '2026-12-24T03:00:00.000Z',
              isAvailable: true,
              product: {
                slug: 'mg-rx-78-2-new',
                name: 'MG RX-78-2',
                brandName: 'Bandai',
                imageUrl: '/uploads/rx-78.webp',
                listPriceVnd: 1_000_000,
                salePriceVnd: 1_000_000,
                discountPercent: 0,
                stock: 3,
                partnerId: null,
              },
            },
          ]),
        );
      }
      writes += 1;
      return Promise.resolve(Response.json({}));
    });
    const place = createRef<HTMLDivElement>();
    renderPage(
      <SessionProvider>
        <SavedProductsProvider>
          <ProductPurchase unit={productOf({ id: 10 })} listingId={10} path="/san-pham/mg-rx-78-2-new" place={place} />
        </SavedProductsProvider>
      </SessionProvider>,
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không kết nối được với shop. Hãy kiểm tra mạng rồi thử lại.');
    const saveButton = screen.getByRole('button', { name: 'Lưu MG RX-78-2 vào yêu thích' });
    expect(saveButton).toBeDisabled();
    fireEvent.click(saveButton);
    expect(writes).toBe(0);

    shouldFail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: 'Bỏ MG RX-78-2 khỏi yêu thích', pressed: true })).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(writes).toBe(0);
  });
});

describe('the card of a product', () => {
  it('tells free shipping, the scale and the first condition, with how many more there are', () => {
    const card = toProductCardData(
      productOf({
        ...{ id: 1, itemType: 'preowned', conditionPercent: 90, salesChannel: 'outlet' },
        conditionLabels: ['2hand / 90%', 'Khớp / Lỏng khớp / Tay trái', 'Phụ kiện / Thiếu súng'],
      }),
    );
    expect(card).toMatchObject({ conditionBadge: '2hand / 90%', isShopOwned: true, isOutlet: true, scale: '1/100' });
    expect(card.conditions.map(shortConditionLabel)).toEqual(['Lỏng khớp · Tay trái', 'Thiếu súng']);
    renderPage(<ShopProductCard product={card} />);
    expect(screen.getByText('Freeship')).toBeInTheDocument();
    expect(screen.getByText('Lỏng khớp · Tay trái')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
  });

  it('promises no free shipping of the shop for goods of a partner or below the first code', () => {
    renderPage(
      <>
        <ShopProductCard product={toProductCardData(productOf({ id: 1, partnerId: 4 }))} />
        <ShopProductCard
          product={toProductCardData(productOf({ id: 2, listPriceVnd: 499_999, salePriceVnd: 499_999 }))}
        />
      </>,
    );
    expect(screen.queryByText('Freeship')).toBeNull();
    expect(screen.getAllByText('Giá thành viên')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Xem và đặt với shop' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Thêm vào giỏ' })).toHaveLength(1);
  });
});
