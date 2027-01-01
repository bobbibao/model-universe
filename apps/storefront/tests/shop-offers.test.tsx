import { screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShopProductCard } from '@/features/catalog/components/shop-product-card';
import { toProductCardData } from '@/features/catalog/utils/product-card';
import { FreeshipProgress } from '@/features/checkout/components/freeship-progress';
import { ShopOffersProvider } from '@/features/promotions/components/shop-offers';
import { toSaleCard } from '@/features/sales/utils/sale-card';
import { PageTexts } from '@/i18n/page-texts';
import { productOf, saleEventOf } from './fake-shop-api';
import { renderPage } from './render-page';
import { fakeVisitorApi } from './visitor-api';

const FREE_SHIPPING = 'GET /api/v1/promotions/free-shipping';
const GIFTS = 'GET /api/v1/gifts/products';
const NO_MORE = { [FREE_SHIPPING]: { body: [] }, [GIFTS]: { body: { productIds: [] } } };
const cardOf = (values: Parameters<typeof productOf>[0]) => (
  <ShopProductCard
    key={values.id}
    product={toProductCardData(productOf({ name: `Kit ${String(values.id)}`, ...values }))}
  />
);
const tileOf = (name: string) => within(screen.getAllByText(name)[0]!.closest('.product-tile')!);

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/cua-hang',
  useRouter: () => ({ push: vi.fn() }),
  Link: ({ href, children }: { readonly href: string; readonly children: ReactNode }) => <a href={href}>{children}</a>,
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the offers on the cards', () => {
  it('asks once for all the cards of a page, and marks those that come with a gift', async () => {
    const { queriesOf } = fakeVisitorApi({
      [FREE_SHIPPING]: { body: [{ code: 'SALE20', minOrderVnd: 900_000, maxShippingVnd: 20_000 }] },
      [GIFTS]: { body: { productIds: [2, 3, 4] } },
    });
    renderPage(
      <ShopOffersProvider>
        {cardOf({ id: 1 })}
        {cardOf({ id: 2, listPriceVnd: 700_000, salePriceVnd: 700_000 })}
        {cardOf({ id: 3, stock: 0 })}
        {cardOf({ id: 4, partnerId: 9 })}
      </ShopOffersProvider>,
    );
    expect(await tileOf('Kit 2').findByText('Quà tặng')).toBeInTheDocument();
    expect(screen.getAllByText('Quà tặng')).toHaveLength(1);
    expect(queriesOf(GIFTS)).toEqual([{ ids: '1,2,3,4' }]);
    expect(queriesOf(FREE_SHIPPING)).toHaveLength(1);
    // The code of the sale starts at 900.000, which only the first one costs.
    await waitFor(() => {
      expect(screen.getAllByText('Freeship')).toHaveLength(1);
    });
    expect(tileOf('Kit 1').getByText('Freeship')).toBeInTheDocument();
  });

  it('keeps the card right when the shop does not answer', async () => {
    fakeVisitorApi({ [FREE_SHIPPING]: { status: 503 }, [GIFTS]: { status: 503 } });
    renderPage(<ShopOffersProvider>{cardOf({ id: 1 })}</ShopOffersProvider>);
    expect(await screen.findByText('Freeship')).toBeInTheDocument();
    expect(screen.queryByText('Quà tặng')).not.toBeInTheDocument();
  });
});

describe('the numbers on a card', () => {
  it('always says how many were sold and how many are left', () => {
    renderPage(
      <>
        {cardOf({ id: 1, sold: 0, stock: 12 })}
        {cardOf({ id: 2, sold: 41, stock: 2 })}
        {cardOf({ id: 3, sold: 5, stock: 0 })}
      </>,
    );
    expect(tileOf('Kit 1').getByText('Đã bán 0')).toBeInTheDocument();
    expect(tileOf('Kit 1').getByText('Còn 12')).toBeInTheDocument();
    expect(tileOf('Kit 2').getByText('Đã bán 41')).toBeInTheDocument();
    expect(tileOf('Kit 2').getByText('Chỉ còn 2')).toBeInTheDocument();
    expect(tileOf('Kit 3').getByText('Đã bán 5')).toBeInTheDocument();
    expect(tileOf('Kit 3').getByText('Tạm hết hàng')).toBeInTheDocument();
  });

  it('counts what was sold of the goods in a sale too', () => {
    const event = saleEventOf(1, 'running', -1);
    expect(toSaleCard(event.products[0]!, event).sold).toBe(7);
  });
});

describe('the way to free shipping in the bag', () => {
  const show = (subtotalVnd: number, answers: Parameters<typeof fakeVisitorApi>[0]) => {
    fakeVisitorApi(answers);
    return renderPage(
      <PageTexts locale="vi" namespaces={['freeshipProgress']}>
        <ShopOffersProvider>
          <FreeshipProgress subtotalVnd={subtotalVnd} appliedVnd={0} isGuest={false} hasFee />
        </ShopOffersProvider>
      </PageTexts>,
    );
  };
  const textOf = (container: HTMLElement) => container.querySelector('.freeship-progress')?.textContent;

  it('leads to the code everybody has, and no further', async () => {
    const body = [{ code: 'FREESHIP10', minOrderVnd: 500_000, maxShippingVnd: 10_000 }];
    const near = show(400_000, { [FREE_SHIPPING]: { body } });
    await waitFor(() => {
      expect(textOf(near.container)).toMatch(/^Mua thêm 100\.000.*để freeship tới 10\.000/);
    });
    near.unmount();
    const reached = show(5_000_000, { [FREE_SHIPPING]: { body } });
    await waitFor(() => {
      expect(textOf(reached.container)).toMatch(/^Đủ freeship tới 10\.000/);
    });
  });

  it('says nothing while the shop has no such code', async () => {
    const { container } = show(400_000, NO_MORE);
    await waitFor(() => {
      expect(textOf(container)).toBeUndefined();
    });
  });
});
