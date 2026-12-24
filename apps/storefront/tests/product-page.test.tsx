import { act, fireEvent, screen, within } from '@testing-library/react';
import { ToastProvider } from '@mu/ui';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductPage, { generateMetadata } from '@/app/[locale]/san-pham/[slug]/page';
import { BuyBarIsland } from '@/features/catalog/islands/buy-bar.island';
import { toProductCardData } from '@/features/catalog/product-card';
import { productOf, stubShopApi } from './fake-shop-api';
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
  usePathname: () => '/san-pham/mg-rx-78-2-new',
  useRouter: () => ({ push: vi.fn() }),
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

describe('the page of a product', () => {
  it('offers every condition of the model at one address', async () => {
    const { container } = renderPage(
      <ToastProvider>{await ProductPage(propsOf('mg-rx-78-2-new', { 'tinh-trang': '11' }))}</ToastProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Thêm vào giỏ' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Báo khi có hàng' })).toBeEnabled();
    expect(screen.getByText('Hết hàng', { selector: '[role=status]' })).toBeInTheDocument();
    expect(screen.getByText('Beam saber')).toBeInTheDocument();
    const conditions = screen.getByRole('navigation', { name: 'Các tình trạng của mẫu này' });
    expect([...conditions.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      '/san-pham/mg-rx-78-2-new',
      '/san-pham/mg-rx-78-2-new?tinh-trang=11',
    ]);
    const [product] = JSON.parse(container.querySelector('script')?.textContent ?? '') as [{ offers: object[] }];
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
    renderPage(<ToastProvider>{await ProductPage(propsOf('mg-rx-78-2-new'))}</ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào giỏ' }));
    expect(await screen.findByText('Trong giỏ đã có 2.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào giỏ' }));

    expect(screen.getByRole('button', { name: 'Thêm vào giỏ' })).toBeDisabled();
    expect(localStorage.getItem('cart')).toBe('[{"productId":10,"quantity":3}]');
    localStorage.clear();
  });

  it('answers price, delivery, payment and returns in sentences', async () => {
    renderPage(<ToastProvider>{await ProductPage(propsOf('mg-rx-78-2-new'))}</ToastProvider>);
    const terms = within(screen.getByRole('region', { name: 'Giá, giao hàng và đổi trả' }));
    expect(terms.getByText(/^MG RX-78-2 \(New\) có giá 1\.000\.000 ₫ .*, còn 3 mô hình\.$/)).toBeInTheDocument();
    expect(terms.getByText(/voucher FREESHIP30 giảm tới 30\.000 ₫ cho đơn từ 500\.000 ₫\./)).toBeInTheDocument();
    expect(terms.getByText(/^Đặt cọc từ 10% tiền hàng/)).toBeInTheDocument();
    expect(
      terms.getByText('Bạn có thể yêu cầu đổi trả trong 30 ngày sau khi nhận hàng, kèm video mở hộp.'),
    ).toBeInTheDocument();
  });

  it('says what comes with the purchase, and what to do with a model one has already', async () => {
    renderPage(<ToastProvider>{await ProductPage(propsOf('mg-rx-78-2-new'))}</ToastProvider>);
    expect(screen.getByText(/^Miễn phí vận chuyển tới 30\.000/)).toBeInTheDocument();
    expect(screen.getByText('Tích 25 điểm')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cầm cố' })).toHaveAttribute('href', '/services/pawn?mau=10');
    expect(screen.getByText('Chưa ráp')).toBeInTheDocument();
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
    renderPage(
      <BuyBarIsland name="MG RX-78-2" summary="New" isInStock>
        <p>Mua ở đây</p>
      </BuyBarIsland>,
    );
    const purchase = screen.getByRole('group', { name: 'Mua hàng' });
    const scrollIntoView = vi.fn();
    purchase.scrollIntoView = scrollIntoView;
    expect(screen.queryByRole('button', { name: 'Chọn & mua' })).not.toBeInTheDocument();

    act(() => {
      see(false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Chọn & mua' }));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(purchase).toHaveFocus();
    act(() => {
      see(true);
    });
    expect(screen.queryByRole('button', { name: 'Chọn & mua' })).not.toBeInTheDocument();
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
});

describe('the card of a product', () => {
  it('tells free shipping, the scale and the first condition, with how many more there are', () => {
    const card = toProductCardData(
      productOf({
        ...{ id: 1, itemType: 'preowned', conditionPercent: 90, salesChannel: 'outlet' },
        conditionLabels: ['2hand / 90%', 'Khớp / Lỏng khớp / Tay trái', 'Phụ kiện / Thiếu súng'],
      }),
    );
    expect(card).toMatchObject({ conditionBadge: '2hand / 90%', isShopOwned: true, isFreeShipping: true });
    expect(card.tags).toEqual(['1/100', 'Outlet', 'Lỏng khớp · Tay trái', '+1']);
  });

  it('promises no free shipping of the shop for goods of a partner or below the first code', () => {
    expect(toProductCardData(productOf({ id: 1, partnerId: 4 }))).toMatchObject({
      isShopOwned: false,
      isFreeShipping: false,
    });
    expect(toProductCardData(productOf({ id: 1, salePriceVnd: 499_999 })).isFreeShipping).toBe(false);
  });
});
