import { act, fireEvent, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PartRoute, { generateMetadata } from '@/app/[locale]/do-le/[slug]/page';
import PartsRoute from '@/app/[locale]/do-le/page';
import ProductRoute from '@/app/[locale]/san-pham/[slug]/page';
import OldProductRoute from '@/app/[locale]/shop/product/[id]/page';
import { PartDetailPage } from '@/features/parts/pages/part-detail-page';
import { parsePartSearch, partsAddress, toPartListQuery } from '@/features/parts/utils/search';
import { PageTexts } from '@/i18n/page-texts';
import { partOf, stubShopApi } from './fake-shop-api';
import { renderPage } from './render-page';
import { fakeVisitorApi } from './visitor-api';

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404');
  },
  permanentRedirect: (path: string) => {
    throw new Error(`308 ${path}`);
  },
}));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/do-le',
  useRouter: () => router,
  Link: ({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { readonly children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
  stubShopApi();
  router.push.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const listOf = (searchParams = {}) =>
  PartsRoute({ params: Promise.resolve({ locale: 'vi' }), searchParams: Promise.resolve(searchParams) });
const propsOf = (slug: string) => ({ params: Promise.resolve({ locale: 'vi', slug }) });
const lastAddress = (): unknown => router.push.mock.calls.at(-1)?.[0];

describe('the filters of loose parts in the address', () => {
  it('are read, asked for and written back', () => {
    const search = parsePartSearch({
      ...{ q: ' kiem ', category: ['kiem', 'khien'], model: 'MG-DESTINY', brand: 'Bandai', series: 'SEED' },
      ...{ scale: '1/100', condition: 'used', minPrice: '0', maxPrice: '300000', inStock: 'true', onSale: 'true' },
      ...{ sort: 'best_selling', page: '2' },
    });
    expect(toPartListQuery(search)).toEqual({
      ...{ page: 2, perPage: 12, sort: 'newest', q: 'kiem', category: ['kiem', 'khien'], model: ['MG-DESTINY'] },
      ...{ brandName: ['Bandai'], series: ['SEED'], scale: ['1/100'], condition: ['used'] },
      ...{ minPriceVnd: 0, maxPriceVnd: 300_000, isInStock: 'true', isOnSale: 'true' },
    });
    const query = new URLSearchParams(partsAddress(search).split('?')[1]);
    expect(query.getAll('category')).toEqual(['kiem', 'khien']);
    expect([query.has('minPrice'), query.has('sort'), query.get('page')]).toEqual([false, false, '2']);
    expect(partsAddress(parsePartSearch({}))).toBe('/do-le');
  });
});

describe('the shelf of loose parts', () => {
  it('shows what a part fits, its price without a member price, and how many are left', async () => {
    renderPage(await listOf());
    const card = within(screen.getByRole('article'));
    expect(card.getByText('Hợp với MG Destiny, RG Destiny')).toBeInTheDocument();
    expect(card.getByText('Còn 3 món')).toBeInTheDocument();
    expect(card.queryByText('Giá thành viên')).toBeNull();
    fireEvent.click(card.getByRole('button', { name: 'Thêm vào giỏ' }));
    expect(localStorage.getItem('cart')).toBe('[{"productId":40,"quantity":1}]');
  });

  it('takes one filter off, or all of them', async () => {
    renderPage(await listOf({ category: 'kiem', model: 'MG-DESTINY', inStock: 'true' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Kiếm' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ bộ lọc: MG Destiny' }));
    expect(lastAddress()).toBe('/do-le?category=kiem&inStock=true');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(lastAddress()).toBe('/do-le');
  });

  it('narrows by a choice at once', async () => {
    renderPage(await listOf());
    fireEvent.click(screen.getByRole('checkbox', { name: 'Đang giảm giá' }));
    expect(lastAddress()).toBe('/do-le?onSale=true');
    fireEvent.click(screen.getByRole('button', { name: /^Tỉ lệ/ }));
    fireEvent.click(screen.getByRole('button', { name: '1/144' }));
    expect(lastAddress()).toBe('/do-le?scale=1%2F144&onSale=true');
  });

  it('suggests parts, models and categories while somebody types, until Escape', async () => {
    const { id, slug, name, imageUrl, salePriceVnd } = partOf();
    renderPage(await listOf());
    vi.useFakeTimers();
    const api = fakeVisitorApi({
      'GET /api/v1/parts/suggestions': {
        body: {
          parts: [{ id, slug, name, imageUrl, salePriceVnd }],
          models: [{ code: 'MG-DESTINY', name: 'MG Destiny' }],
          categories: [{ slug: 'kiem', name: 'Kiếm', nameEn: null }],
        },
      },
    });
    const field = screen.getByRole('searchbox');
    fireEvent.change(field, { target: { value: 'destiny' } });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(api.queriesOf('GET /api/v1/parts/suggestions')).toEqual([{ q: 'destiny' }]);
    const links = within(screen.getByRole('group', { name: 'Gợi ý' })).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/do-le?category=kiem',
      '/do-le?model=MG-DESTINY',
      '/do-le/kiem-destiny',
    ]);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Gợi ý' })).toBeNull();
  });
});

describe('the page of a loose part', () => {
  const renderPart = (part = partOf()) =>
    renderPage(
      <PageTexts locale="vi" namespaces={['parts', 'experience']}>
        <PartDetailPage part={part} terms={['Đổi trả trong 30 ngày.']} />
      </PageTexts>,
    );

  it('names every model it was tried on, with the condition of a doubtful one', async () => {
    const { container } = renderPage(await PartRoute(propsOf('kiem-destiny')));
    expect(screen.getByRole('link', { name: 'MG Destiny' })).toHaveAttribute('href', '/do-le?model=MG-DESTINY');
    expect(screen.getByText('Đã xác nhận lắp vừa')).toBeInTheDocument();
    expect(screen.getByText('Lắp được khi có điều kiện: Gọt chốt 1 mm')).toBeInTheDocument();
    expect(screen.getByText('Chốt 3 mm')).toBeInTheDocument();
    expect(screen.getByText(/đổi trả trong 30 ngày/)).toBeInTheDocument();
    const [schema] = JSON.parse(container.querySelector('script')?.textContent ?? '') as [object];
    expect(schema).toMatchObject({
      sku: 'UM-DL-VK-0001',
      offers: { url: 'https://shop.example/vi/do-le/kiem-destiny', price: 200_000 },
    });
    expect((await generateMetadata(propsOf('kiem-destiny'))).description).toContain('MG Destiny, RG Destiny');
  });

  it('puts as many into the bag as are left, and shows both prices of a sale', () => {
    renderPart(partOf({ salePriceVnd: 150_000, discountPercent: 25, stock: 2 }));
    expect(screen.getByText('-25%')).toBeInTheDocument();
    const more = screen.getByRole('button', { name: 'Tăng số lượng' });
    fireEvent.click(more);
    expect(more).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào giỏ hàng' }));
    expect(localStorage.getItem('cart')).toBe('[{"productId":40,"quantity":2}]');
  });

  it('tells a defect, and sells nothing while it is sold out', () => {
    renderPart(partOf({ stock: 0, defect: { place: 'Lưỡi kiếm', severity: 'light', effect: 'xước nhẹ' } }));
    expect(screen.getByText('Lưỡi kiếm: xước nhẹ')).toBeInTheDocument();
    expect(screen.getByText('Món này đang hết hàng.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeNull();
  });

  it('has one address, wherever somebody comes from', async () => {
    await expect(PartRoute(propsOf('40'))).rejects.toThrow('308 /vi/do-le/kiem-destiny');
    await expect(PartRoute(propsOf('khong-co'))).rejects.toThrow('404');
    const old = OldProductRoute({ params: Promise.resolve({ locale: 'vi', id: '40' }) });
    await expect(old).rejects.toThrow('308 /vi/do-le/kiem-destiny');
    const asProduct = ProductRoute({ ...propsOf('kiem-destiny'), searchParams: Promise.resolve({}) });
    await expect(asProduct).rejects.toThrow('308 /vi/do-le/kiem-destiny');
  });
});
