import { act, fireEvent, screen } from '@testing-library/react';
import { type AnchorHTMLAttributes, createRef, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/toast';
import ProductPage, { generateMetadata } from '@/app/[locale]/san-pham/[slug]/page';
import { ProductDockIsland } from '@/features/catalog/islands/product-dock.island';
import { shortConditionLabel, toProductCardData } from '@/features/catalog/product-card';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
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

describe('the page of a product', () => {
  it('offers every condition of the model at one address', async () => {
    const { container } = renderPage(await ProductPage(propsOf('mg-rx-78-2-new', { 'tinh-trang': '11' })));
    expect(screen.queryByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Nhận thông báo khi có hàng' })).toHaveAttribute(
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
    renderPage(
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
    expect(await screen.findByText('Có thể thêm tối đa 1 mô hình nữa.')).toBeInTheDocument();
    expect(localStorage.getItem('cart')).toBe('[{"productId":10,"quantity":2}]');

    fireEvent.click(screen.getByRole('button', { name: 'Giảm số lượng' }));
    fireEvent.click(add);
    fireEvent.click(add);
    expect(await screen.findByText('Giỏ đã đạt số lượng tồn kho hiện có.')).toBeInTheDocument();
    expect(localStorage.getItem('cart')).toBe('[{"productId":10,"quantity":3}]');
    localStorage.clear();
  });

  it('says what comes with the purchase, and what to do with a model one has already', async () => {
    renderPage(await ProductPage(propsOf('mg-rx-78-2-new')));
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
        <ProductDockIsland name="MG RX-78-2" condition="New" price="900.000 ₫" isInStock place={place} />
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
    expect(card).toMatchObject({ conditionBadge: '2hand / 90%', isShopOwned: true, isOutlet: true, scale: '1/100' });
    expect(card.conditions.map(shortConditionLabel)).toEqual(['Lỏng khớp · Tay trái', 'Thiếu súng']);
    renderPage(<ShopProductCardIsland product={card} />);
    expect(screen.getByText('Freeship')).toBeInTheDocument();
    expect(screen.getByText('Lỏng khớp · Tay trái')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
  });

  it('promises no free shipping of the shop for goods of a partner or below the first code', () => {
    renderPage(
      <>
        <ShopProductCardIsland product={toProductCardData(productOf({ id: 1, partnerId: 4 }))} />
        <ShopProductCardIsland
          product={toProductCardData(productOf({ id: 2, listPriceVnd: 499_999, salePriceVnd: 499_999 }))}
        />
      </>,
    );
    expect(screen.queryByText('Freeship')).toBeNull();
    expect(screen.getAllByText('Giá thành viên')).toHaveLength(1);
  });
});
