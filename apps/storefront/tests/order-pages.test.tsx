import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { type AnchorHTMLAttributes, type ReactNode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderHistoryPage from '@/app/[locale]/order-history/page';
import ThankYouPage from '@/app/[locale]/thank-you/page';
import { ThankYouPage as ThankYouView } from '@/features/orders/pages/thank-you-page';
import type { Order } from '@/features/orders/utils/order';
import { SessionProvider } from '@/features/session/components/session-provider';
import { CANCEL_REQUEST, orderOf, ordersOf, quoteOf, sessionOf, shipmentOf } from './checkout-fixtures';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const useRouterMock = vi.hoisted(() => vi.fn(() => router));
vi.mock('@/i18n/navigation', () => ({
  useRouter: useRouterMock,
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

const ME = 'GET /api/v1/auth/me';
const ORDER = 'GET /api/v1/orders/21';
const SHIPMENTS = 'GET /api/v1/orders/21/shipments';
const PAYMENT = 'GET /api/v1/orders/21/payment';
const CHECK = 'POST /api/v1/orders/21/payment/reconcile';
const SIGNED_IN = { [ME]: { body: { user: ACCOUNT } } };

const show = (page: ReactNode) => renderPage(<SessionProvider>{page}</SessionProvider>);
const props = (search: Record<string, string> = {}) => ({
  params: Promise.resolve({ locale: 'vi' }),
  searchParams: Promise.resolve(search),
});
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
/** The orders of the page, the only one of them open. */
const showOrder = async (values: Partial<Order>, answers: Parameters<typeof fakeVisitorApi>[0] = {}) => {
  const api = fakeVisitorApi({ ...ordersOf(orderOf(values)), ...answers });
  const page = show(await OrderHistoryPage(props({ order: '21' })));
  return { ...api, ...page };
};

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  useRouterMock.mockImplementation(() => router);
  vi.useFakeTimers({ now: new Date('2026-12-24T03:10:00.000Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('who is not signed in', () => {
  it('signs in first and comes back', async () => {
    fakeVisitorApi({ [ME]: { body: { user: null } } });
    window.history.replaceState(null, '', '/?order=21');
    show(await OrderHistoryPage(props({ order: '21' })));
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/auth/signin?redirect=%2Forder-history%3Forder%3D21');
    });
    window.history.replaceState(null, '', '/');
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
    expect(
      await screen.findByText('Bạn đã quay lại mà chưa thanh toán. Mã QR vẫn còn hiệu lực trong giỏ hàng.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về giỏ hàng' })).toHaveAttribute('href', '/cart');
  });

  it('shows the placed order with the amounts of the server', async () => {
    const benefitSnapshot = {
      ...{ voucher: { source: 'member', couponCode: 'MEMBER-7', discountVnd: 100_000, discountPercent: 10 } },
      ...{ freeship: { couponCode: 'SHIP30', shippingDiscountVnd: 30_000 }, eligibleProductIds: [3], earnedPoints: 22 },
    };
    fakeVisitorApi({
      ...SIGNED_IN,
      [ORDER]: { body: orderOf({ benefitSnapshot }) },
      [SHIPMENTS]: { body: [] },
    });
    show(await ThankYouPage(props({ orderId: '21' })));
    expect(await screen.findByRole('heading', { name: /An/, level: 1 })).toBeInTheDocument();
    expect(screen.getByText('MU21')).toBeInTheDocument();
    // The member price is the price of each item, so the code is no discount of its own.
    expect(screen.getAllByText('900.000 ₫')).toHaveLength(2);
    expect(screen.getByText('1.000.000 ₫')).toBeInTheDocument();
    expect(screen.queryByText(/MEMBER-7/)).not.toBeInTheDocument();
    for (const text of ['-30.000 ₫', '907.000 ₫', '90.000 ₫', '817.000 ₫'])
      expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('shows when the customer comes for the order', async () => {
    const requested = { address: '1 Đường Thử', city: 'Thành phố Hồ Chí Minh', date: '2026-12-28', slot: '09-12' };
    const meeting = { status: 'WAITING_FOR_APPOINTMENT', requested, changeRequest: null, history: [] };
    fakeVisitorApi({
      ...SIGNED_IN,
      [ORDER]: { body: orderOf({ fulfillmentMethod: 'DIRECT_MEETING', meeting }) },
      'GET /api/v1/shipping/showroom': { body: { showroom: null } },
    });
    show(await ThankYouPage(props({ orderId: '21' })));
    expect(await screen.findByText(/^28\/12\/2026 · /)).toBeInTheDocument();
  });

  it('knows no order of somebody else', async () => {
    fakeVisitorApi({ ...SIGNED_IN, [ORDER]: { status: 404, body: { error: 'x', code: 'not_found' } } });
    show(await ThankYouPage(props({ orderId: '21' })));
    expect(await screen.findByText(/^Chưa xác minh được đơn hàng/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Giỏ hàng' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem đơn hàng của bạn' })).toHaveAttribute('href', '/order-history');
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('offers retry without falsely claiming payment failed when checking a session errors', async () => {
    let isFailed = true;
    fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/checkout/sessions/8': () =>
        isFailed ? refusal(500, 'SERVER_ERROR') : { body: sessionOf({ status: 'COMPLETED', orderId: 21 }) },
    });
    show(await ThankYouPage(props({ session: '8', payment: 'return' })));

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    expect(screen.queryByText(/^Đã nhận tiền nhưng không tạo được đơn/)).not.toBeInTheDocument();
    isFailed = false;
    fireEvent.click(retry);
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/thank-you?orderId=21');
    });
  });

  it('keeps the placed order panel visible while reading the order again after a payment', async () => {
    const unpaidPayment = {
      ...{ link: null, onlinePayment: true, paid: false, paymentDueAt: '2026-12-25T03:00:00.000Z' },
      ...{ prepaidVnd: 0, upfrontDueVnd: 90_000, receivingAccount: null },
    };
    let orderReads = 0;
    const { callsOf } = fakeVisitorApi({
      ...SIGNED_IN,
      [ORDER]: () => ({ body: orderOf(orderReads === 1 ? { prepaidVnd: 0, transfers: [] } : { prepaidVnd: 90_000 }) }),
      [SHIPMENTS]: { body: [] },
      [PAYMENT]: { body: unpaidPayment },
      [CHECK]: { body: { ...unpaidPayment, paid: true, prepaidVnd: 90_000 } },
    });
    let releaseReload: (() => void) | undefined;
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit): Promise<Response> => {
      const url = typeof target === 'string' ? target : target.url;
      const method = typeof target === 'string' ? (init?.method ?? 'GET') : target.method;
      if (method === 'GET' && new URL(url, globalThis.location.href).pathname === '/api/v1/orders/21') {
        orderReads += 1;
        if (orderReads === 2) {
          await new Promise<void>((resolve) => {
            releaseReload = resolve;
          });
        }
      }
      return baseFetch(target, init);
    });

    show(await ThankYouPage(props({ orderId: '21' })));
    await waitFor(() => {
      expect(releaseReload).toBeDefined();
    });
    expect(screen.getByText('MU21')).toBeInTheDocument();
    expect(document.querySelector('.thanks-spinner')).toBeNull();

    releaseReload?.();
    await waitFor(() => {
      expect(callsOf(ORDER)).toHaveLength(2);
    });
    expect(screen.getByText('MU21')).toBeInTheDocument();
  });

  it('sends no further session check on rerender after a failure until retry is pressed', async () => {
    useRouterMock.mockImplementation(() => ({ push: router.push, replace: router.replace }));
    let isFailed = true;
    const { callsOf } = fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/checkout/sessions/8': () =>
        isFailed ? refusal(500, 'SERVER_ERROR') : { body: sessionOf({ status: 'COMPLETED', orderId: 21 }) },
    });
    let setOutcome: ((next: string) => void) | undefined;
    const Harness = () => {
      const [outcome, update] = useState('return');
      setOutcome = update;
      return <ThankYouView locale="vi" orderId={null} sessionId={8} outcome={outcome} />;
    };
    show(<Harness />);

    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(callsOf('GET /api/v1/checkout/sessions/8')).toHaveLength(1);

    act(() => {
      setOutcome?.('cancel');
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    });
    expect(callsOf('GET /api/v1/checkout/sessions/8')).toHaveLength(1);

    isFailed = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/thank-you?orderId=21');
    });
    expect(callsOf('GET /api/v1/checkout/sessions/8')).toHaveLength(2);
  });
});

describe('the orders of a customer', () => {
  it('lists them with what is paid', async () => {
    fakeVisitorApi(ordersOf(orderOf()));
    show(await OrderHistoryPage(props()));
    const card = within(await screen.findByRole('article', { name: /Đơn MU21/ }));
    expect(card.getByText('Đang chuẩn bị hàng')).toBeInTheDocument();
    expect(card.getByText('Đã thanh toán 90.000 ₫ · Thu khi nhận 817.000 ₫')).toBeInTheDocument();
    expect(card.queryByRole('list', { name: 'Tiến trình đơn hàng' })).not.toBeInTheDocument();
    fireEvent.click(card.getByRole('button', { name: 'Xem chi tiết' }));
    expect(card.getByRole('list', { name: 'Tiến trình đơn hàng' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Chờ giao hàng/ })).toHaveTextContent('1');
  });

  it('shows a checkout that waits for its money above them', async () => {
    fakeVisitorApi({
      ...ordersOf(orderOf()),
      'GET /api/v1/checkout/sessions': { body: [sessionOf()] },
    });
    show(await OrderHistoryPage(props()));
    expect(await screen.findByText('Phiên thanh toán MUC8')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Chờ thanh toán/ })).toHaveTextContent('1');
    fireEvent.click(await screen.findByRole('button', { name: 'Mở mã QR' }));
    expect(await screen.findByTitle('Mã VietQR thanh toán')).toBeInTheDocument();
  });

  it('follows the parcels of one', async () => {
    const second = shipmentOf({ id: 2, parcelIndex: 2, trackingCode: 'TEST2', status: 'DELIVERED' });
    await showOrder(
      { status: 'SHIPPED' },
      {
        [SHIPMENTS]: { body: [shipmentOf(), second] },
        'POST /api/v1/orders/21/shipments/refresh': refusal(429, 'TOO_MANY_REQUESTS', { 'Retry-After': '60' }),
      },
    );
    expect(await screen.findByText('TEST1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /huỷ đơn/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^Kiện 2/ }));
    expect(screen.getByText('TEST2')).toBeInTheDocument();
    press('Cập nhật trạng thái mới nhất');
    expect(await screen.findByText(/1 phút/)).toBeInTheDocument();
  });

  it('asks the shop to cancel one that is paid, with a reason', async () => {
    const cancel = 'PUT /api/v1/orders/21/cancel';
    let cancelRequest: Order['cancelRequest'] = null;
    const { callsOf } = await showOrder(
      {},
      {
        [ORDER]: () => ({ body: orderOf({ cancelRequest }) }),
        [cancel]: () => {
          cancelRequest = CANCEL_REQUEST;
          return { body: orderOf({ cancelRequest }) };
        },
      },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu huỷ đơn' }));

    const dialog = within(await screen.findByRole('dialog'));
    const send = dialog.getByRole('button', { name: 'Gửi yêu cầu huỷ' });
    expect(send).toBeDisabled();
    fireEvent.click(dialog.getByRole('radio', { name: 'Lý do khác' }));
    expect(send).toBeDisabled();
    fireEvent.click(dialog.getByRole('radio', { name: /trùng/ }));
    fireEvent.click(send);
    expect(await screen.findByText('Yêu cầu huỷ đơn đang chờ cửa hàng xử lý.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yêu cầu huỷ đơn' })).not.toBeInTheDocument();
    expect(callsOf(cancel)).toEqual([{ reason: 'duplicate_order', note: '' }]);
  });

  it('puts the goods of an old one in the bag as far as the shop has them', async () => {
    const [line] = quoteOf().lines;
    await showOrder(
      { status: 'CANCELLED', prepaidVnd: 0 },
      { 'POST /api/v1/cart/quote': { body: quoteOf({ lines: [{ ...line!, availableStock: 1 }] }) } },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Mua lại' }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/cart');
    });
    expect(JSON.parse(localStorage.getItem('cart') ?? '')).toEqual([{ productId: 3, quantity: 1 }]);
  });

  it('ignores a second buy-again click while quoting and adds items once', async () => {
    const [line] = quoteOf().lines;
    const { callsOf } = await showOrder(
      { status: 'CANCELLED', prepaidVnd: 0 },
      { 'POST /api/v1/cart/quote': { body: quoteOf({ lines: [{ ...line!, availableStock: 5 }] }) } },
    );
    const button = await screen.findByRole('button', { name: 'Mua lại' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/cart');
    });
    expect(callsOf('POST /api/v1/cart/quote')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('cart') ?? '')).toEqual([{ productId: 3, quantity: 2 }]);
  });

  it('shows an error with retry instead of an empty list when loading orders fails', async () => {
    let isFailed = true;
    fakeVisitorApi({
      ...ordersOf(orderOf()),
      'GET /api/v1/orders': () =>
        isFailed ? refusal(500, 'SERVER_ERROR') : { body: { items: [orderOf()], total: 1 } },
    });
    show(await OrderHistoryPage(props()));

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    expect(screen.queryByText('Bạn chưa có đơn hàng nào.')).not.toBeInTheDocument();
    isFailed = false;
    fireEvent.click(retry);
    expect(await screen.findByRole('article', { name: /Đơn MU21/ })).toBeInTheDocument();
  });
});

describe('the money of an order', () => {
  const DUE = { prepaidVnd: 0, transfers: [] };
  const paymentOf = (values: object) => ({
    [PAYMENT]: {
      body: {
        ...{ link: null, onlinePayment: false, paid: false, paymentDueAt: '2026-12-25T03:00:00.000Z' },
        ...{ prepaidVnd: 0, upfrontDueVnd: 90_000, receivingAccount: null, ...values },
      },
    },
  });

  it('says where to transfer it by hand, and says so when the shop has no account yet', async () => {
    const account = { bankName: 'Test Bank', accountNumber: '000000000000', accountHolder: 'MODEL UNIVERSE TEST' };
    const { unmount } = await showOrder(DUE, paymentOf({ prepaidVnd: 10_000, receivingAccount: account }));
    const transfer = within(await screen.findByRole('region', { name: 'Chờ chuyển khoản đặt cọc' }));
    for (const text of ['000000000000', 'MODEL UNIVERSE TEST', 'MU21', '80.000 ₫'])
      expect(transfer.getByText(text)).toBeInTheDocument();
    unmount();

    await showOrder(DUE, paymentOf({}));
    expect(await screen.findByText(/^Cửa hàng sẽ liên hệ gửi thông tin tài khoản/)).toBeInTheDocument();
  });

  it('opens a new QR code only when the customer asks for one', async () => {
    const link = 'POST /api/v1/orders/21/payment-link';
    const { callsOf } = await showOrder(DUE, {
      ...paymentOf({ onlinePayment: true }),
      [link]: { body: sessionOf().payment },
      [CHECK]: { body: paymentOf({ onlinePayment: true })[PAYMENT].body },
    });
    const ask = await screen.findByRole('button', { name: 'Hiện mã QR thanh toán' });
    expect(callsOf(link)).toEqual([]);
    fireEvent.click(ask);
    expect(await screen.findByTitle('Mã VietQR thanh toán')).toBeInTheDocument();
    expect(callsOf(link)).toEqual([{ locale: 'vi' }]);
  });

  it('offers no QR code once the time to pay is over', async () => {
    const isOver = { onlinePayment: true, paymentDueAt: '2026-12-24T03:00:00.000Z' };
    await showOrder(DUE, paymentOf(isOver));
    expect(
      await screen.findByText(
        'Đơn đã quá hạn thanh toán nên không thể thanh toán nữa; đơn sẽ được huỷ tự động. Hãy đặt lại từ giỏ hàng để có giá và tồn kho mới nhất.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hiện mã QR thanh toán' })).not.toBeInTheDocument();
  });

  it('shows an error with retry when loading payment details fails', async () => {
    let isFailed = true;
    const account = { bankName: 'Test Bank', accountNumber: '000000000000', accountHolder: 'MODEL UNIVERSE TEST' };
    await showOrder(DUE, {
      [PAYMENT]: () => (isFailed ? refusal(500, 'SERVER_ERROR') : paymentOf({ receivingAccount: account })[PAYMENT]),
    });

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    isFailed = false;
    fireEvent.click(retry);
    expect(await screen.findByRole('region', { name: 'Chờ chuyển khoản đặt cọc' })).toBeInTheDocument();
  });

  it('asks for the account when the shop cannot pay back by itself', async () => {
    const refund = 'POST /api/v1/orders/21/refunds';
    let isAsked = false;
    const orderNow = () =>
      orderOf({
        ...{ status: 'CANCELLED', cancelReason: 'other', outstandingVnd: 0, refundableVnd: isAsked ? 0 : 90_000 },
        refunds: isAsked
          ? [
              {
                ...{ id: 4, amountVnd: 90_000, status: 'requested', createdAt: '2026-12-24T03:10:00.000Z' },
                ...{ completedAt: null, isPayoutFailed: false, paidFrom: null },
              },
            ]
          : [],
      });
    const { callsOf } = await showOrder(orderNow(), {
      [ORDER]: () => ({ body: orderNow() }),
      [refund]: () => {
        isAsked = true;
        return { status: 201, body: {} };
      },
    });
    expect(await screen.findByText('90.000 ₫ · chờ bạn gửi tài khoản nhận hoàn')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Số tiền/)).toHaveAttribute('readonly');
    const fill = (label: RegExp, value: string): void => {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    };
    fill(/^Ngân hàng nhận/, '970416');
    fill(/^Số tài khoản/, '0000 1111');
    fill(/^Tên chủ/, 'AN NGUYEN');
    fill(/^Ghi chú cho shop/, 'Shop hết hàng');
    press('Gửi yêu cầu hoàn tiền');
    expect(await screen.findByText('Hoàn 90.000 ₫')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi yêu cầu hoàn tiền' })).not.toBeInTheDocument();
    expect(callsOf(refund)).toEqual([
      {
        ...{ amountVnd: 90_000, reason: 'Shop hết hàng' },
        account: { bank: '970416', number: '00001111', holder: 'AN NGUYEN' },
      },
    ]);
  });

  it('formats dates as DD/MM/YYYY on /en and keeps heading order without skips', async () => {
    fakeVisitorApi({
      ...ordersOf(orderOf({ status: 'DELIVERED', createdAt: '2026-12-24T03:10:00.000Z' })),
      'GET /api/v1/returns/orders/21': {
        body: {
          refusal: null,
          deadline: '2027-01-25T03:00:00.000Z',
          lines: [{ orderItemId: 1, returnable: 1 }],
          returns: [],
        },
      },
    });
    const page = await OrderHistoryPage({
      params: Promise.resolve({ locale: 'en' }),
      searchParams: Promise.resolve({ order: '21' }),
    });
    renderPage(<SessionProvider>{page}</SessionProvider>, 'en');

    const orderHeading = await screen.findByRole('heading', { level: 2, name: /Order MU21/ });
    expect(orderHeading).toHaveTextContent('24/12/2026');
    expect(orderHeading).not.toHaveTextContent('12/24/2026');
    const returnsHeading = await screen.findByRole('heading', { level: 3, name: 'Returns and model support' });
    expect(returnsHeading).toBeInTheDocument();

    const levels = screen.getAllByRole('heading').map((heading) => Number(heading.tagName.slice(1)));
    expect(levels[0]).toBe(1);
    for (let index = 1; index < levels.length; index += 1) {
      expect(levels[index]! - levels[index - 1]!).toBeLessThanOrEqual(1);
    }

    fireEvent.click(screen.getByRole('button', { name: 'Open a support case' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('heading', { level: 2 })).toBeInTheDocument();
  });

  it('shows included gifts on order history, order details, and the thank-you page', async () => {
    const gifts = [
      { giftId: 1, name: 'Móc khóa Gundam', imageUrl: '/uploads/keychain.webp', quantity: 2 },
      { giftId: 2, name: 'Sticker RX-78', imageUrl: null, quantity: 1 },
    ];
    const order = orderOf({ gifts });
    fakeVisitorApi(ordersOf(order));
    const { unmount } = show(await OrderHistoryPage(props()));

    const card = within(await screen.findByRole('article', { name: /Đơn MU21/ }));
    const cardGifts = card.getByRole('region', { name: 'Quà tặng kèm' });
    expect(within(cardGifts).getByText('Móc khóa Gundam')).toBeInTheDocument();
    expect(within(cardGifts).getByText('× 2')).toBeInTheDocument();
    expect(within(cardGifts).getByText('Sticker RX-78')).toBeInTheDocument();
    expect(within(cardGifts).getAllByText('Miễn phí')).toHaveLength(2);
    expect(cardGifts.querySelectorAll('.included-gift-thumb.is-fallback svg')).toHaveLength(1);
    expect(within(cardGifts).queryAllByRole('link')).toEqual([]);
    expect(within(cardGifts).queryAllByRole('button')).toEqual([]);

    fireEvent.click(card.getByRole('button', { name: 'Xem chi tiết' }));
    expect(card.getAllByRole('region', { name: 'Quà tặng kèm' })).toHaveLength(1);
    const levels = screen.getAllByRole('heading').map((heading) => Number(heading.tagName.slice(1)));
    expect(levels[0]).toBe(1);
    for (let index = 1; index < levels.length; index += 1) {
      expect(levels[index]! - levels[index - 1]!).toBeLessThanOrEqual(1);
    }
    unmount();

    fakeVisitorApi({ ...SIGNED_IN, [ORDER]: { body: order }, [SHIPMENTS]: { body: [] } });
    show(await ThankYouPage(props({ orderId: '21' })));
    const thanksGifts = await screen.findByRole('region', { name: 'Quà tặng kèm' });
    expect(within(thanksGifts).getByText('Móc khóa Gundam')).toBeInTheDocument();
    expect(within(thanksGifts).getByText('× 2')).toBeInTheDocument();
    expect(within(thanksGifts).getAllByText('Miễn phí')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: /2 mô hình/ })).toBeInTheDocument();
  });
});
