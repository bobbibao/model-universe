import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '@mu/ui';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CartPage from '@/app/[locale]/cart/page';
import OrderHistoryPage from '@/app/[locale]/order-history/page';
import ThankYouPage from '@/app/[locale]/thank-you/page';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { CANCEL_REQUEST, orderOf, quoteOf, sessionOf, shipmentOf } from './checkout-fixtures';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const address = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/order-history',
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

const show = (page: ReactNode) =>
  renderPage(
    <ToastProvider>
      <SessionProvider>{page}</SessionProvider>
    </ToastProvider>,
  );
const props = (search: Record<string, string> = {}) => ({
  params: Promise.resolve({ locale: 'vi' }),
  searchParams: Promise.resolve(search),
});
const fillBag = (...items: readonly { readonly productId: number; readonly quantity: number }[]): void => {
  localStorage.setItem('cart', JSON.stringify(items));
};
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
/** The button waits until every amount belongs to what the page shows. */
const pay = async (label = 'Thanh toán bằng mã QR'): Promise<void> => {
  await screen.findByText('907.000 ₫');
  const button = screen.getByRole('button', { name: label });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  fireEvent.click(button);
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
    expect(await screen.findByText('Giỏ hàng đang trống')).toBeInTheDocument();
  });

  it('shows a guest the prices of the server and the way to sign in', async () => {
    const quote = quoteOf({ discountVnd: 0, voucherDiscountVnd: 0, shippingDiscountVnd: 0, totalVnd: 1_000_000 });
    const { callsOf } = fakeVisitorApi({ ...GUEST, [QUOTE]: { body: quote } });
    show(await CartPage(props()));

    expect(await screen.findByRole('heading', { name: 'HG Aerial' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đăng nhập để đặt hàng' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=%2Fcart',
    );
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
    expect(await screen.findByText('907.000 ₫')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
  });

  it('asks who is signed in again when the customer comes back from another tab', async () => {
    let user: typeof ACCOUNT | null = ACCOUNT;
    fakeVisitorApi({ ...CHECKOUT, [ME]: () => ({ body: { user } }) });
    show(await CartPage(props()));
    await screen.findByText('907.000 ₫');
    user = null;
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findByRole('link', { name: 'Đăng nhập để đặt hàng' })).toBeInTheDocument();
  });

  it('keeps what cannot be bought out of the order until the customer decides', async () => {
    const [line] = quoteOf().lines;
    const lines = [{ ...line!, status: 'INSUFFICIENT_STOCK' as const, availableStock: 1, lineTotalVnd: 0 }];
    fakeVisitorApi({ ...CHECKOUT, [QUOTE]: { body: quoteOf({ lines, hasIssues: true }) } });
    show(await CartPage(props()));

    expect(await screen.findByText('Shop chỉ còn 1 sản phẩm.')).toBeInTheDocument();
    await pay();
    expect(await screen.findByText('Hãy chỉnh lại các mô hình không còn đủ hàng.')).toBeInTheDocument();
    press('Giảm còn 1');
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
    for (const text of ['907.000 ₫', '817.000 ₫', 'MUC8', 'ACB'])
      expect(within(dialog).getByText(text)).toBeInTheDocument();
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
    expect(await screen.findByText('Chuyển trước')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Đặt cọc · 90\.000\s₫/ })).toBeChecked();
    await pay('Đặt đơn, chuyển khoản sau');
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/thank-you?orderId=30');
    });
    expect(callsOf(OPEN)).toEqual([]);
    expect(callsOf(QUOTE).at(-1)).toMatchObject({ isCourierDelivery: true });
  });

  it('offers a transfer by hand when no QR can be opened, and places nothing before the answer', async () => {
    const { callsOf } = fakeVisitorApi({
      ...{ ...CHECKOUT, [OPEN]: refusal(503, 'PAYMENT_UNAVAILABLE'), [PLACE]: { status: 201, body: { orderId: 30 } } },
    });
    show(await CartPage(props()));
    await pay();
    const dialog = await screen.findByRole('alertdialog');
    expect(callsOf(PLACE)).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đặt đơn, chuyển khoản sau' }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/thank-you?orderId=30');
    });
    expect(callsOf(PLACE)).toHaveLength(1);
  });

  it('keeps a payment that waits above the bag, until the customer gives it up', async () => {
    const { callsOf } = fakeVisitorApi({
      ...{ ...CHECKOUT, 'GET /api/v1/checkout/sessions': { body: [sessionOf()] } },
      'POST /api/v1/checkout/sessions/8/cancel': { body: sessionOf({ status: 'CANCELLED' }) },
    });
    show(await CartPage(props()));
    expect(await screen.findByText('Cần chuyển 90.000 ₫, tổng đơn 907.000 ₫.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thanh toán bằng mã QR' })).toBeDisabled();
    press('Hủy thanh toán');
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hủy thanh toán' }));
    await waitFor(() => {
      expect(callsOf('POST /api/v1/checkout/sessions/8/cancel')).toHaveLength(1);
      expect(screen.queryByText('Đang chờ thanh toán')).not.toBeInTheDocument();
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
    await screen.findByText('907.000 ₫');
    await new Promise((resolve) => {
      setTimeout(resolve, 1200);
    });
    expect(callsOf(KEEP)).toEqual([]);
  });
});

describe('after the payment page', () => {
  it('goes to the order when it exists', async () => {
    fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/checkout/sessions/8': { body: sessionOf({ status: 'COMPLETED', orderId: 21 }) },
    });
    show(await ThankYouPage(props({ session: '8', payment: 'return' })));
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/thank-you?orderId=21');
    });
  });

  it('says that nothing is paid to who turned back', async () => {
    fakeVisitorApi({ ...SIGNED_IN, 'GET /api/v1/checkout/sessions/8': { body: sessionOf() } });
    show(await ThankYouPage(props({ session: '8', payment: 'cancel' })));
    expect(await screen.findByText('Bạn chưa thanh toán')).toBeInTheDocument();
  });

  it('shows the placed order', async () => {
    fakeVisitorApi({ ...SIGNED_IN, 'GET /api/v1/orders/21': { body: orderOf() } });
    show(await ThankYouPage(props({ orderId: '21' })));
    expect(await screen.findByRole('heading', { name: 'Đặt hàng thành công' })).toBeInTheDocument();
    expect(screen.getByText('Mã đơn: MU21')).toBeInTheDocument();
  });

  it('shows when the customer comes for the order', async () => {
    const requested = { address: '1 Đường Thử', city: 'Thành phố Hồ Chí Minh', date: '2026-12-28', slot: '09-12' };
    const meeting = { status: 'WAITING_FOR_APPOINTMENT', requested, changeRequest: null, history: [] };
    const order = orderOf({ fulfillmentMethod: 'DIRECT_MEETING', meeting });
    fakeVisitorApi({ ...SIGNED_IN, 'GET /api/v1/orders/21': { body: order } });
    show(await ThankYouPage(props({ orderId: '21' })));
    expect(await screen.findByText('Bạn chọn: 28/12/2026, 9h – 12h')).toBeInTheDocument();
  });
});

describe('the orders of a customer', () => {
  const LIST = {
    ...SIGNED_IN,
    'GET /api/v1/checkout/sessions': { body: [] },
    'GET /api/v1/orders/summary': { body: { all: 1, to_pay: 0, to_ship: 1, shipping: 0, returns: 0 } },
    'GET /api/v1/orders': { body: { items: [orderOf()], page: 1, perPage: 10, total: 1 } },
  };
  const DETAIL = {
    ...SIGNED_IN,
    'GET /api/v1/orders/21': { body: orderOf() },
    'GET /api/v1/orders/21/shipments': { body: [] },
  };

  it('lists them with what is paid', async () => {
    fakeVisitorApi(LIST);
    show(await OrderHistoryPage(props()));
    expect(await screen.findByRole('link', { name: /MU21$/ })).toHaveAttribute('href', '/order-history?order=21');
    expect(screen.getByText('Đã thanh toán 90.000 ₫')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Chờ giao hàng/ })).toHaveTextContent('1');
  });

  it('follows the parcels of one', async () => {
    fakeVisitorApi({
      ...DETAIL,
      'GET /api/v1/orders/21': { body: orderOf({ status: 'SHIPPED' }) },
      'GET /api/v1/orders/21/shipments': { body: [shipmentOf()] },
      'POST /api/v1/orders/21/shipments/refresh': refusal(429, 'TOO_MANY_REQUESTS', { 'Retry-After': '60' }),
    });
    show(await OrderHistoryPage(props({ order: '21' })));
    expect(await screen.findByText('Đang trung chuyển')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /hủy đơn/i })).not.toBeInTheDocument();
    press('Cập nhật trạng thái mới nhất');
    expect(await screen.findByText(/Hãy thử lại sau 1 phút/)).toBeInTheDocument();
  });

  it('asks the shop to cancel one that is paid, with a reason', async () => {
    const cancel = 'PUT /api/v1/orders/21/cancel';
    const { callsOf } = fakeVisitorApi({ ...DETAIL, [cancel]: { body: orderOf({ cancelRequest: CANCEL_REQUEST }) } });
    show(await OrderHistoryPage(props({ order: '21' })));
    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu hủy đơn' }));

    const send = within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Gửi yêu cầu hủy' });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Lý do khác' }));
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Đặt trùng đơn' }));
    fireEvent.click(send);
    expect(await screen.findByText('Yêu cầu hủy đang chờ shop xử lý.')).toBeInTheDocument();
    expect(callsOf(cancel)).toEqual([{ reason: 'duplicate_order', note: '' }]);
  });

  it('says where to transfer the money by hand, and says so when the shop has no account yet', async () => {
    const account = { bankName: 'Test Bank', accountNumber: '000000000000', accountHolder: 'MODEL UNIVERSE TEST' };
    const paymentOf = (receivingAccount: typeof account | null) => ({
      ...DETAIL,
      'GET /api/v1/orders/21': { body: orderOf({ prepaidVnd: 0, transfers: [] }) },
      'GET /api/v1/orders/21/payment': {
        body: {
          ...{ link: null, onlinePayment: false, paid: false, paymentDueAt: '2026-12-25T03:00:00.000Z' },
          ...{ prepaidVnd: 10_000, upfrontDueVnd: 90_000, receivingAccount },
        },
      },
    });
    fakeVisitorApi(paymentOf(account));
    const { unmount } = show(await OrderHistoryPage(props({ order: '21' })));
    expect(await screen.findByText('000000000000')).toBeInTheDocument();
    expect(screen.getByText('MODEL UNIVERSE TEST')).toBeInTheDocument();
    expect(screen.getByText('MU21')).toBeInTheDocument();
    expect(screen.getByText('80.000 ₫')).toBeInTheDocument();
    unmount();

    fakeVisitorApi(paymentOf(null));
    show(await OrderHistoryPage(props({ order: '21' })));
    expect(await screen.findByText(/^Shop sẽ .*tài khoản/)).toBeInTheDocument();
  });

  it('opens a new QR code for one that waits for its payment', async () => {
    const link = 'POST /api/v1/orders/21/payment-link';
    fakeVisitorApi({
      ...DETAIL,
      'GET /api/v1/orders/21': { body: orderOf({ prepaidVnd: 0, transfers: [] }) },
      'GET /api/v1/orders/21/payment': {
        body: {
          ...{ link: null, onlinePayment: true, paid: false, paymentDueAt: '2026-12-25T03:00:00.000Z' },
          ...{ prepaidVnd: 0, upfrontDueVnd: 90_000, receivingAccount: null },
        },
      },
      [link]: { body: sessionOf().payment },
    });
    show(await OrderHistoryPage(props({ order: '21' })));
    fireEvent.click(await screen.findByRole('button', { name: 'Hiện mã QR thanh toán' }));
    expect(await screen.findByTitle('Mã VietQR thanh toán')).toBeInTheDocument();
  });

  it('asks for the account when the shop cannot pay back by itself', async () => {
    const cancelled = { status: 'CANCELLED', cancelReason: 'other', outstandingVnd: 0 } as const;
    const refund = 'POST /api/v1/orders/21/refunds';
    let refundableVnd = 90_000;
    const { callsOf } = fakeVisitorApi({
      ...DETAIL,
      'GET /api/v1/orders/21': () => ({ body: orderOf({ ...cancelled, refundableVnd }) }),
      [refund]: () => {
        refundableVnd = 0;
        return { status: 201, body: {} };
      },
    });
    show(await OrderHistoryPage(props({ order: '21' })));
    expect(await screen.findByText(/để hoàn lại 90.000 ₫ bạn đã trả/)).toBeInTheDocument();
    press('Yêu cầu hoàn tiền');
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByLabelText(/^Số tiền/)).toBeDisabled();
    fireEvent.change(document.querySelector('select')!, { target: { value: '970416' } });
    fireEvent.change(dialog.getByLabelText(/^Số tài khoản/), { target: { value: '0000 1111' } });
    fireEvent.change(dialog.getByLabelText(/^Tên chủ/), { target: { value: 'AN NGUYEN' } });
    fireEvent.change(dialog.getByLabelText(/^Lý do/), { target: { value: 'Shop hết hàng' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Gửi yêu cầu hoàn tiền' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Yêu cầu hoàn tiền' })).not.toBeInTheDocument();
    });
    expect(callsOf(refund)).toEqual([
      {
        ...{ amountVnd: 90_000, reason: 'Shop hết hàng' },
        account: { bank: '970416', number: '00001111', holder: 'AN NGUYEN' },
      },
    ]);
  });

  it('knows no order of somebody else', async () => {
    fakeVisitorApi({ ...DETAIL, 'GET /api/v1/orders/21': { status: 404, body: { error: 'x', code: 'not_found' } } });
    show(await OrderHistoryPage(props({ order: '21' })));
    expect(await screen.findByText('Không tìm thấy đơn hàng này.')).toBeInTheDocument();
  });
});
