import { fireEvent, screen } from '@testing-library/react';
import { ToastProvider } from '@mu/ui';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductPage, { generateMetadata } from '@/app/[locale]/san-pham/[slug]/page';
import { stubShopApi } from './fake-shop-api';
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
    expect(screen.getByRole('button', { name: 'Nhận thông báo khi có hàng' })).toBeEnabled();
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
