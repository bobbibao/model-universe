import { fireEvent, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomeBanners } from '@/features/home/components/home-banners';
import { HomePage } from '@/features/home/pages/home-page';
import { bannerPhotos, salePhotos, shopPhotos, vouchersOfToday } from '@/features/home/utils/data';
import type { Promotions } from '@/features/promotions/utils/promotions';
import { SessionProvider } from '@/features/session/components/session-provider';
import { PageTexts } from '@/i18n/page-texts';
import { RX_78, RX_78_USED, stubShopApi, stubShopApiFailure } from './fake-shop-api';
import { renderPage } from './render-page';
import { fakeVisitorApi } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/',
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

const openHome = async (locale: 'vi' | 'en' = 'vi') => {
  const view = await HomePage({ locale });
  fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: null } } });
  return renderPage(<SessionProvider>{view}</SessionProvider>, locale);
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('the home page', () => {
  it('leads to the running sale, the offers, the brands and the prices under a million', async () => {
    const { askedFor } = stubShopApi();
    await openHome();

    const doors = screen.getByRole('navigation', { name: 'Lối tắt ưu đãi' });
    expect(within(doors).getAllByRole('link')).toHaveLength(6);
    expect(within(doors).getByRole('link', { name: 'Flash Sale' })).toHaveAttribute('href', '/su-kien/1');
    expect(within(doors).getByRole('link', { name: 'Điểm danh' })).toHaveAttribute('href', '/uu-dai#daily');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const sale = within(screen.getByRole('region', { name: 'Sự kiện ưu đãi' }));
    expect(sale.getByRole('heading', { name: 'Sale 1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Bandai/ })).toHaveAttribute('href', '/cua-hang?brand=Bandai');
    expect(screen.getByRole('heading', { name: 'Giá tốt dưới 1 triệu' })).toBeInTheDocument();
    expect(askedFor().some((url) => url.includes('maxListPriceVnd=1000000'))).toBe(true);
    expect(screen.getByText('Nhận tới 83% giá bán thực')).toBeInTheDocument();
  });

  it('does not request best sellers twice or fetch unused condition trees on home load', async () => {
    const { askedFor } = stubShopApi();
    await openHome();
    const calls = askedFor();
    const plainBestSellers = calls.filter(
      (url) => url.startsWith('products?') && url.includes('sort=best_selling') && !url.includes('maxListPriceVnd='),
    );
    expect(plainBestSellers).toHaveLength(1);
    expect(calls.some((url) => url.startsWith('condition-types') || url.startsWith('condition-nodes'))).toBe(false);
  });

  it('puts a product of a shelf into the bag, but no more than the shop has', async () => {
    stubShopApi();
    await openHome();
    const shelf = within(screen.getByRole('region', { name: 'Bán chạy nhất' }));
    const [add] = shelf.getAllByRole('button', { name: 'Thêm vào giỏ' });
    for (let press = 0; press < 4 && add; press += 1) fireEvent.click(add);
    expect(localStorage.getItem('cart')).toBe(JSON.stringify([{ productId: RX_78.id, quantity: RX_78.stock }]));
    expect(await screen.findByText('Giỏ đã đạt số lượng tồn kho hiện có.')).toBeInTheDocument();
  });

  it('is whole in English and without the server', async () => {
    stubShopApiFailure();
    await openHome('en');
    expect(screen.getByRole('link', { name: 'Flash sale' })).toHaveAttribute('href', '/uu-dai#sale');
    expect(screen.queryByRole('heading', { name: 'New arrivals' })).not.toBeInTheDocument();
  });

  it('writes countdown days in the language of the banner', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-24T00:00:00.000Z'));
    const sale = {
      href: '/su-kien/1',
      title: 'Flash Sale',
      maximumPercent: 25,
      endsAt: '2026-12-26T05:00:00.000Z',
    };
    const freeShipping = [{ code: 'FREESHIP10', minOrderVnd: 500_000, maxShippingVnd: 10_000 }];
    const photos = { shop: [], sale: [], vouchers: [], freeship: [], member: [] };

    const { unmount } = renderPage(
      <PageTexts locale="vi" namespaces={['home', 'homePromotions', 'tiers']}>
        <HomeBanners sale={sale} freeShipping={freeShipping} photos={photos} />
      </PageTexts>,
      'vi',
    );
    expect(screen.getByText('2 ngày')).toBeInTheDocument();
    expect(screen.queryByText('2d')).toBeNull();
    unmount();

    renderPage(
      <PageTexts locale="en" namespaces={['home', 'homePromotions', 'tiers']}>
        <HomeBanners sale={sale} freeShipping={freeShipping} photos={photos} />
      </PageTexts>,
      'en',
    );
    expect(screen.getByText('2d')).toBeInTheDocument();
  });
});

describe('what the home page chooses', () => {
  it('pictures only what somebody can buy, each banner with other products', () => {
    const products = [1, 2, 3, 4].map((id) => ({ ...RX_78, id }));
    expect(bannerPhotos([RX_78_USED, ...products], 3).map(({ id }) => id)).toEqual([4, 1, 2]);
    expect(bannerPhotos([RX_78_USED])).toEqual([]);
  });

  it('opens with photos of the shop only, the fourth product first when in stock', () => {
    const own = 'https://media.example';
    const products = [1, 2, 3, 4].map((id) => ({ ...RX_78, id, imageUrl: `${own}/uploads/${String(id)}.webp` }));
    const elsewhere = { ...RX_78, id: 5, imageUrl: 'https://maker.example/uploads/5.webp' };
    expect(shopPhotos([...products, elsewhere], own).map(({ id }) => id)).toEqual([4, 1, 2]);
    const soldOutFourth = [...products.slice(0, 3), { ...products[3]!, stock: 0 }];
    expect(shopPhotos(soldOutFourth, own).map(({ id }) => id)).toEqual([1, 2, 3]);
    expect(shopPhotos([elsewhere], own)).toEqual([]);
    expect(shopPhotos(products, undefined)).toEqual([]);
  });

  it('skips sold-out or pictureless sale items on the sale banner and falls back to in-stock kits', () => {
    const missing = { ...RX_78, id: 20, imageUrl: '  ' };
    const soldOut = { ...RX_78, id: 21, stock: 0 };
    const fallback = { ...RX_78, id: 22, imageUrl: '/uploads/ok.webp' };
    expect(salePhotos([missing, soldOut], [fallback]).map(({ id }) => id)).toEqual([22]);
    expect(salePhotos([missing, fallback], []).map(({ id }) => id)).toEqual([22]);
  });

  it('leaves out the vouchers that are all gone', () => {
    const code = { id: 1, code: 'FREESHIP30' };
    const drops = [
      { id: 2, claimLimit: 5, remaining: 0 },
      { id: 3, claimLimit: 5, remaining: 2 },
      { id: 4, claimLimit: null, remaining: null },
    ];
    const promotions: Partial<Record<keyof Promotions, unknown>> = { standing: [code], drops };
    expect(vouchersOfToday(promotions as Promotions).map(({ id }) => id)).toEqual([1, 3, 4]);
  });
});
