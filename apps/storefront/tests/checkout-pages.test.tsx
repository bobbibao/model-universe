import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CartPage from '@/app/[locale]/cart/page';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { orderOf, quoteOf, sessionOf } from './checkout-fixtures';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const address = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/cart',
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

const DELIVERY = {
  ...{ provinceCode: 'P29', provinceName: 'Thành phố Hồ Chí Minh', districtCode: '', districtName: '' },
  ...{ communeCode: 'P29C0101', communeName: 'Phường Bến Nghé', street: '1 Đường Thử' },
  ...{ latitude: null, longitude: null },
};
const HOME = {
  ...{ id: 3, label: 'Nhà', version: 1, delivery: DELIVERY },
  shipping: {
    ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', ward: 'Phường Bến Nghé' },
    ...{ district: null, city: 'Thành phố Hồ Chí Minh', note: null },
  },
};
const CARRIER = {
  ...{ carrierId: 1, carrierName: 'GHN', shipmentFeeVnd: 32_000, insuranceFeeVnd: 5000, feeVnd: 37_000 },
  ...{ estimatedPickup: null, estimatedDelivery: '2 – 3 ngày' },
};
const OFFER = { feeVnd: 37_000, carrier: CARRIER, options: [CARRIER], source: 'superai', parcels: 1 };
const VOUCHERS = {
  ...{ ruleVersion: 'v1', rank: null, unpricedProductIds: [], options: [] },
  ...{ bestCode: 'MEMBER', bestFreeshipCode: 'SHIP30' },
};

const ME = 'GET /api/v1/auth/me';
const QUOTE = 'POST /api/v1/cart/quote';
const OPEN = 'POST /api/v1/checkout/sessions';
const PLACE = 'POST /api/v1/orders';
const GUEST = { [ME]: { body: { user: null } } };
const SIGNED_IN = { [ME]: { body: { user: ACCOUNT } } };
const CHECKOUT = {
  ...SIGNED_IN,
  'GET /api/v1/addresses': { body: [HOME] },
  'GET /api/v1/shipping/config': { body: { hasAreas: true, codLimitVnd: 50_000_000, mapStyleUrl: null } },
  'GET /api/v1/shipping/showroom': { body: { showroom: null } },
  'GET /api/v1/checkout/sessions': { body: [] },
  'POST /api/v1/cart/delivery': { body: OFFER },
  'POST /api/v1/vouchers/evaluate': { body: VOUCHERS },
  [QUOTE]: { body: quoteOf() },
};

const show = (page: ReactNode) => renderPage(<SessionProvider>{page}</SessionProvider>);
const props = (search: Record<string, string> = {}) => ({
  params: Promise.resolve({ locale: 'vi' }),
  searchParams: Promise.resolve(search),
});
const fillBag = (...items: readonly { readonly productId: number; readonly quantity: number }[]): void => {
  localStorage.setItem('cart', JSON.stringify(items));
};
/** The total of the server is there, and the order can be looked over before it is placed. */
const review = async (action: string): Promise<HTMLElement> => {
  await screen.findAllByText('907.000 ₫');
  const [button] = await screen.findAllByRole('button', { name: action });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  fireEvent.click(button!);
  return screen.findByRole('dialog', { name: 'Xác nhận đặt hàng' });
};
const pay = async (): Promise<void> => {
  fireEvent.click(within(await review('Thanh toán')).getByRole('button', { name: 'Thanh toán bằng mã QR' }));
};

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  fillBag({ productId: 3, quantity: 2 });
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  address.search = '';
});

describe('the bag', () => {
  it('says when nothing is in it', async () => {
    localStorage.clear();
    fakeVisitorApi(GUEST);
    show(await CartPage(props()));
    expect(await screen.findByText('Mô hình tiếp theo đang đợi bạn. Giỏ hàng hiện trống.')).toBeInTheDocument();
  });

  it('shows a guest the prices of the server and the way to sign in', async () => {
    const quote = quoteOf({ discountVnd: 0, voucherDiscountVnd: 0, shippingDiscountVnd: 0, totalVnd: 1_000_000 });
    const { callsOf } = fakeVisitorApi({ ...GUEST, [QUOTE]: { body: quote } });
    show(await CartPage(props()));

    expect(await screen.findAllByRole('link', { name: 'HG Aerial' })).not.toHaveLength(0);
    for (const link of screen.getAllByRole('link', { name: 'Đăng nhập để đặt hàng' }))
      expect(link).toHaveAttribute('href', '/auth/signin?redirect=%2Fcart');
    expect(callsOf(QUOTE)).toEqual([
      {
        ...{ items: [{ productId: 3, quantity: 2 }], couponCode: null, freeshipCode: null, shippingFeeVnd: 0 },
        isCourierDelivery: false,
      },
    ]);
  });

  it('starts with the code of the link that led here', async () => {
    address.search = 'coupon=SALE10';
    const { callsOf } = fakeVisitorApi(CHECKOUT);
    show(await CartPage(props()));

    await waitFor(() => {
      expect(callsOf(QUOTE).at(-1)).toMatchObject({ couponCode: 'SALE10' });
    });
    expect(callsOf('POST /api/v1/vouchers/evaluate').at(-1)).toMatchObject({ codes: ['SALE10'] });
  });

  it('goes on with the best code when the chosen one stopped fitting', async () => {
    address.search = 'freeship=SHIP50';
    const refused = {
      ...{ code: 'SHIP50', benefitType: 'freeship', title: 'Freeship 50K', refusal: 'MINIMUM_ORDER' },
      ...{ missingVnd: 1_000_000, discountVnd: 0, expiresAt: '2030-01-01T00:00:00.000Z' },
    };
    const { callsOf } = fakeVisitorApi({
      ...CHECKOUT,
      'POST /api/v1/vouchers/evaluate': { body: { ...VOUCHERS, options: [refused] } },
      [QUOTE]: (body) =>
        (body as { freeshipCode: string | null }).freeshipCode === 'SHIP50'
          ? refusal(400, 'MINIMUM_ORDER')
          : { body: quoteOf() },
    });
    show(await CartPage(props()));
    await waitFor(() => {
      expect(callsOf(QUOTE).at(-1)).toMatchObject({ freeshipCode: 'SHIP30', shippingFeeVnd: 37_000 });
    });
    expect(await screen.findAllByText('907.000 ₫')).not.toHaveLength(0);
  });

  it('asks who is signed in again when the customer comes back from another tab', async () => {
    let user: typeof ACCOUNT | null = ACCOUNT;
    fakeVisitorApi({ ...CHECKOUT, [ME]: () => ({ body: { user } }) });
    show(await CartPage(props()));
    await screen.findAllByText('907.000 ₫');
    user = null;
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findAllByRole('link', { name: 'Đăng nhập để đặt hàng' })).not.toHaveLength(0);
  });

  it('keeps what cannot be bought out of the order until the customer decides', async () => {
    const [line] = quoteOf().lines;
    const lines = [{ ...line!, status: 'INSUFFICIENT_STOCK' as const, availableStock: 1, lineTotalVnd: 0 }];
    fakeVisitorApi({ ...CHECKOUT, [QUOTE]: { body: quoteOf({ lines, hasIssues: true }) } });
    show(await CartPage(props()));

    const reduce = await screen.findByRole('button', { name: 'Giảm còn 1' });
    for (const button of screen.getAllByRole('button', { name: 'Thanh toán' })) expect(button).toBeDisabled();
    fireEvent.click(reduce);
    expect(JSON.parse(localStorage.getItem('cart') ?? '')).toEqual([{ productId: 3, quantity: 1 }]);
  });
});

describe('the checkout', () => {
  it('sends what the customer saw and shows the QR code with the amounts of the server', async () => {
    const { callsOf } = fakeVisitorApi({ ...CHECKOUT, [OPEN]: { status: 201, body: sessionOf() } });
    show(await CartPage(props()));
    await pay();

    const dialog = await screen.findByRole('dialog', { name: 'Quét mã QR để thanh toán' });
    expect(within(dialog).getByTitle('Mã VietQR thanh toán')).toBeInTheDocument();
    for (const text of ['907.000 ₫', '817.000 ₫', 'MUC8'])
      expect(within(dialog).getAllByText(text)).not.toHaveLength(0);
    expect(within(dialog).getByRole('img', { name: 'ACB' })).toBeInTheDocument();
    expect(callsOf(QUOTE).at(-1)).toMatchObject({
      couponCode: 'MEMBER',
      freeshipCode: 'SHIP30',
      shippingFeeVnd: 37_000,
    });
    expect(callsOf(OPEN)).toEqual([
      expect.objectContaining({
        ...{ items: [{ productId: 3, quantity: 2 }], quoteId: 'made-up-quote', expectedTotalVnd: 907_000 },
        ...{ couponCode: 'MEMBER', freeshipCode: 'SHIP30', paymentPlan: 'deposit', locale: 'vi' },
        ...{ fulfillmentMethod: 'COURIER_COD', deliveryAddress: DELIVERY, meeting: null },
      }),
    ]);
  });

  it('empties the bag and goes to the order once it is paid', async () => {
    fakeVisitorApi({ ...CHECKOUT, [OPEN]: { status: 201, body: sessionOf({ status: 'COMPLETED', orderId: 21 }) } });
    show(await CartPage(props()));
    await pay();
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/thank-you?orderId=21');
    });
    expect(localStorage.getItem('cart')).toBe('[]');
  });

  it('keeps what another tab put into the bag while the customer paid', async () => {
    fakeVisitorApi({
      ...CHECKOUT,
      [OPEN]: () => {
        fillBag({ productId: 3, quantity: 2 }, { productId: 5, quantity: 1 });
        return { status: 201, body: sessionOf({ status: 'COMPLETED', orderId: 21 }) };
      },
      'GET /api/v1/orders/21': { body: orderOf() },
    });
    show(await CartPage(props()));
    await pay();
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('cart') ?? '')).toEqual([{ productId: 5, quantity: 1 }]);
    });
  });

  it('says why the server refuses, asks for the prices again and sends the same request again', async () => {
    const { callsOf } = fakeVisitorApi({ ...CHECKOUT, [OPEN]: refusal(409, 'PRICE_CHANGED') });
    show(await CartPage(props()));
    await pay();
    expect(await screen.findByText(/^Giá vừa thay đổi/)).toBeInTheDocument();
    await waitFor(() => {
      expect(callsOf(QUOTE).length).toBeGreaterThan(1);
    });
    await pay();
    await waitFor(() => {
      expect(callsOf(OPEN)).toHaveLength(2);
    });
    const [first, second] = callsOf(OPEN) as readonly { readonly requestKey: string }[];
    expect(second?.requestKey).toBe(first?.requestKey);
  });

  it('says what to transfer first, and places the order at once while online payment is off', async () => {
    const quote = { body: quoteOf({ isOnlinePayment: false }) };
    const { callsOf } = fakeVisitorApi({
      ...CHECKOUT,
      [QUOTE]: quote,
      [PLACE]: { status: 201, body: { orderId: 30 } },
    });
    show(await CartPage(props()));
    expect(await screen.findByRole('radio', { name: /^Đặt cọc · 90\.000\s₫/ })).toBeChecked();
    fireEvent.click(within(await review('Kiểm tra đơn hàng')).getByRole('button', { name: 'Đặt hàng' }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/thank-you?orderId=30');
    });
    expect(callsOf(OPEN)).toEqual([]);
    expect(callsOf(QUOTE).at(-1)).toMatchObject({ isCourierDelivery: true });
  });

  it('says so when no QR can be opened, and places nothing', async () => {
    const { callsOf } = fakeVisitorApi({ ...CHECKOUT, [OPEN]: refusal(503, 'PAYMENT_UNAVAILABLE') });
    show(await CartPage(props()));
    await pay();
    expect(await screen.findByText(/^Chưa mở được thanh toán/)).toBeInTheDocument();
    expect(callsOf(PLACE)).toEqual([]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('keeps a payment that waits above the bag, until the customer gives it up', async () => {
    const { callsOf } = fakeVisitorApi({
      ...{ ...CHECKOUT, 'GET /api/v1/checkout/sessions': { body: [sessionOf()] } },
      'POST /api/v1/checkout/sessions/8/cancel': { body: sessionOf({ status: 'CANCELLED' }) },
    });
    show(await CartPage(props()));
    expect(await screen.findByText(/^Cần thanh toán 90\.000 ₫ \/ tổng 907\.000 ₫/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Tiếp tục thanh toán' })[0]!);
    const dialog = within(await screen.findByRole('dialog', { name: 'Quét mã QR để thanh toán' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Hủy thanh toán' }));
    expect(callsOf('POST /api/v1/checkout/sessions/8/cancel')).toEqual([]);
    expect(dialog.getByText('Hủy thanh toán này?')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Hủy thanh toán' }));
    await waitFor(() => {
      expect(callsOf('POST /api/v1/checkout/sessions/8/cancel')).toHaveLength(1);
      expect(screen.queryByText('Phiên thanh toán MUC8')).not.toBeInTheDocument();
    });
  });
});

describe('the contact of a new customer', () => {
  const KEEP = 'POST /api/v1/users/me/checkout-contact';

  it('is kept from the checkout, before any order', async () => {
    const newcomer = { ...ACCOUNT, phone: null, address: null };
    const { callsOf } = fakeVisitorApi({
      ...CHECKOUT,
      [ME]: { body: { user: newcomer } },
      [KEEP]: { body: { saved: ['phone', 'address'] } },
    });
    show(await CartPage(props()));
    await waitFor(() => {
      expect(callsOf(KEEP)).toEqual([
        expect.objectContaining({
          phone: HOME.shipping.phone,
          street: HOME.shipping.address,
          city: HOME.shipping.city,
        }),
      ]);
    });
  });

  it('is left alone when the account has both', async () => {
    const { callsOf } = fakeVisitorApi(CHECKOUT);
    show(await CartPage(props()));
    await screen.findAllByText('907.000 ₫');
    await new Promise((resolve) => {
      setTimeout(resolve, 1200);
    });
    expect(callsOf(KEEP)).toEqual([]);
  });
});
