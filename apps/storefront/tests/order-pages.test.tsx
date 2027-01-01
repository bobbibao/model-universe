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

  it('shows an offline retry alert instead of spinning forever when session check fails on order history', async () => {
    let isOffline = true;
    fakeVisitorApi({
      ...ordersOf(orderOf()),
      [ME]: () => {
        if (isOffline) throw new TypeError('Failed to fetch');
        return { body: { user: ACCOUNT } };
      },
    });
    show(await OrderHistoryPage(props()));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa kết nối được cửa hàng. Kiểm tra kết nối và thử lại.');
    isOffline = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('article', { name: /Đơn MU21/ })).toBeInTheDocument();
  });

  it('shows a retry alert instead of spinning forever when session check fails on thank-you', async () => {
    let isFailed = true;
    fakeVisitorApi({
      [ME]: () => (isFailed ? { status: 500 } : { body: { user: ACCOUNT } }),
      [ORDER]: { body: orderOf() },
      [SHIPMENTS]: { body: [] },
    });
    show(await ThankYouPage(props({ orderId: '21' })));
    const alert = await screen.findByRole('alert');
    isFailed = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('MU21')).toBeInTheDocument();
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

  it('asks in large letters to film the opening of the parcel, right after the order is placed', async () => {
    fakeVisitorApi({ ...SIGNED_IN, [ORDER]: { body: orderOf() }, [SHIPMENTS]: { body: [] } });
    show(await ThankYouPage(props({ orderId: '21' })));
    const notice = within(await screen.findByRole('region', { name: 'Quay video mở hàng' }));
    expect(notice.getByRole('heading', { level: 2, name: 'Quay video mở hàng' })).toBeInTheDocument();
    expect(notice.getAllByRole('listitem')).toHaveLength(4);
    expect(notice.getByText(/rõ mã vận đơn/)).toBeInTheDocument();
    expect(notice.getByText(/báo shop trong 24 giờ/)).toBeInTheDocument();
    expect(notice.getByRole('link', { name: 'Zalo' })).toBeInTheDocument();
    expect(notice.queryByRole('button', { name: 'Báo lỗi cho shop' })).not.toBeInTheDocument();
  });

  it('asks nothing of who collects the order at the shop', async () => {
    fakeVisitorApi({
      ...SIGNED_IN,
      [ORDER]: { body: orderOf({ fulfillmentMethod: 'DIRECT_MEETING' }) },
      'GET /api/v1/shipping/showroom': { body: { showroom: null } },
    });
    show(await ThankYouPage(props({ orderId: '21' })));
    expect(await screen.findByRole('link', { name: 'Xem đơn hàng của bạn' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Quay video mở hàng' })).not.toBeInTheDocument();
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

  it('shows the reconciliation problem with retry on the thank-you page when checking payment fails', async () => {
    const unpaidPayment = {
      ...{ link: null, onlinePayment: true, paid: false, paymentDueAt: '2026-12-25T03:00:00.000Z' },
      ...{ prepaidVnd: 0, upfrontDueVnd: 90_000, receivingAccount: null },
    };
    let isFailed = true;
    const { callsOf } = fakeVisitorApi({
      ...SIGNED_IN,
      [ORDER]: () => ({ body: orderOf(isFailed ? { prepaidVnd: 0, transfers: [] } : { prepaidVnd: 90_000 }) }),
      [SHIPMENTS]: { body: [] },
      [PAYMENT]: { body: unpaidPayment },
      [CHECK]: () =>
        isFailed
          ? refusal(429, 'TOO_MANY_REQUESTS', { 'Retry-After': '60' })
          : { body: { ...unpaidPayment, paid: true, prepaidVnd: 90_000 } },
    });
    show(await ThankYouPage(props({ orderId: '21', payment: 'return' })));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Bạn thao tác quá nhiều lần. Vui lòng thử lại sau 1 phút.');
    expect(callsOf(CHECK)).toHaveLength(1);

    isFailed = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(callsOf(CHECK)).toHaveLength(2);
      expect(callsOf(ORDER)).toHaveLength(2);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('stops polling and offers retry when a subsequent checkout session poll fails after OPEN', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T03:10:00.000Z'), toFake: ['Date', 'setInterval', 'clearInterval'] });
    let attempt = 0;
    const { callsOf } = fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/checkout/sessions/8': () => {
        attempt += 1;
        if (attempt === 1) return { body: sessionOf({ status: 'OPEN', orderId: null }) };
        if (attempt === 2) throw new TypeError('Failed to fetch');
        return { body: sessionOf({ status: 'COMPLETED', orderId: 21 }) };
      },
    });
    show(await ThankYouPage(props({ session: '8', payment: 'return' })));

    expect(await screen.findByText(/^Đang chờ payOS xác nhận thanh toán/)).toBeInTheDocument();
    expect(callsOf('GET /api/v1/checkout/sessions/8')).toHaveLength(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa kết nối được cửa hàng. Kiểm tra kết nối và thử lại.');
    expect(screen.queryByText(/^Đang chờ payOS xác nhận thanh toán/)).not.toBeInTheDocument();
    expect(callsOf('GET /api/v1/checkout/sessions/8')).toHaveLength(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000);
    });
    expect(callsOf('GET /api/v1/checkout/sessions/8')).toHaveLength(2);

    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/thank-you?orderId=21');
    });
    expect(callsOf('GET /api/v1/checkout/sessions/8')).toHaveLength(3);
  });

  it('does not overlap a slow initial checkout session check with polling', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T03:10:00.000Z'), toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { callsOf } = fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/checkout/sessions/8': { body: sessionOf({ status: 'OPEN', orderId: null }) },
    });
    let sessionRequests = 0;
    let markInitialStarted: (() => void) | undefined;
    const initialStarted = new Promise<void>((resolve) => {
      markInitialStarted = resolve;
    });
    let markSecondStarted: (() => void) | undefined;
    const secondStarted = new Promise<void>((resolve) => {
      markSecondStarted = resolve;
    });
    let releaseInitial: (() => void) | undefined;
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit): Promise<Response> => {
      const url = typeof target === 'string' ? target : target.url;
      if (new URL(url, globalThis.location.href).pathname === '/api/v1/checkout/sessions/8') {
        sessionRequests += 1;
        if (sessionRequests === 1) {
          markInitialStarted?.();
          await new Promise<void>((resolve) => {
            releaseInitial = resolve;
          });
        } else if (sessionRequests === 2) {
          markSecondStarted?.();
        }
      }
      return baseFetch(target, init);
    });

    show(await ThankYouPage(props({ session: '8', payment: 'return' })));
    await initialStarted;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000);
    });
    expect(sessionRequests).toBe(1);

    releaseInitial?.();
    expect(await screen.findByText(/^Đang chờ payOS xác nhận thanh toán/)).toBeInTheDocument();
    expect(callsOf('GET /api/v1/checkout/sessions/8')).toHaveLength(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    await secondStarted;
    expect(sessionRequests).toBe(2);
  });

  it('clears the previous customer order when another account signs in on tab return', async () => {
    let currentUser = ACCOUNT;
    fakeVisitorApi({
      [ME]: () => ({ body: { user: currentUser } }),
      [ORDER]: () =>
        currentUser.id === ACCOUNT.id
          ? { body: orderOf() }
          : { status: 404, body: { error: 'Not found', code: 'not_found' } },
      [SHIPMENTS]: { body: [] },
    });

    show(await ThankYouPage(props({ orderId: '21' })));
    expect(await screen.findByText('MU21')).toBeInTheDocument();
    expect(screen.getByText(/An Nguyễn · 0900000001/)).toBeInTheDocument();

    currentUser = { ...ACCOUNT, id: 99, firstName: 'Bình', email: 'b@shop.example' };
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(await screen.findByText(/^Chưa xác minh được đơn hàng/)).toBeInTheDocument();
    expect(screen.queryByText('MU21')).not.toBeInTheDocument();
    expect(screen.queryByText(/An Nguyễn/)).not.toBeInTheDocument();
    expect(screen.queryByText(/0900000001/)).not.toBeInTheDocument();
  });

  it('refreshes the order and updates paid amounts when payment status already reports paid', async () => {
    let orderReads = 0;
    const { callsOf } = fakeVisitorApi({
      ...SIGNED_IN,
      [ORDER]: () => {
        orderReads += 1;
        return { body: orderOf(orderReads === 1 ? { prepaidVnd: 0, transfers: [] } : { prepaidVnd: 90_000 }) };
      },
      [SHIPMENTS]: { body: [] },
      [PAYMENT]: {
        body: {
          ...{ link: null, onlinePayment: true, paid: true, paymentDueAt: '2026-12-25T03:00:00.000Z' },
          ...{ prepaidVnd: 90_000, upfrontDueVnd: 90_000, receivingAccount: null },
        },
      },
      [CHECK]: { status: 500 },
    });

    show(await ThankYouPage(props({ orderId: '21' })));
    await waitFor(() => {
      expect(callsOf(ORDER)).toHaveLength(2);
    });
    expect(callsOf(CHECK)).toHaveLength(0);
    const paidLabel = screen.getByText('Đã thanh toán');
    expect(paidLabel.parentElement).toHaveTextContent('90.000 ₫');
    expect(screen.queryByText('Cần thanh toán trước')).not.toBeInTheDocument();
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

  it('reminds of the film while the parcel is on its way, and until its faults can be reported no more', async () => {
    const NOTICE = { name: 'Quay video mở hàng' };
    const showIn = async (values: Partial<Order>) => {
      fakeVisitorApi(ordersOf(orderOf(values)));
      const page = show(await OrderHistoryPage(props()));
      await screen.findByText('Đơn MU21');
      return page;
    };
    const shipped = await showIn({ status: 'SHIPPED' });
    expect(screen.getByRole('region', NOTICE)).toHaveTextContent('báo shop trong 24 giờ');
    shipped.unmount();

    // It arrived an hour ago, by the clock of this test.
    const arrived = await showIn({ status: 'DELIVERED', deliveredAt: '2026-12-24T02:10:00.000Z' });
    const notice = within(screen.getByRole('region', NOTICE));
    expect(notice.getByRole('heading', { name: 'Hàng đã tới: quay video trước khi mở' })).toBeInTheDocument();
    expect(notice.getByText(/^Gửi yêu cầu trên web trước 09:10 25\/12\/26/)).toBeInTheDocument();
    fireEvent.click(notice.getByRole('button', { name: 'Báo lỗi cho shop' }));
    expect(screen.getByRole('button', { name: 'Thu gọn' })).toHaveAttribute('aria-expanded', 'true');
    arrived.unmount();

    const late = await showIn({ status: 'DELIVERED', deliveredAt: '2026-12-23T03:09:00.000Z' });
    expect(screen.queryByRole('region', NOTICE)).not.toBeInTheDocument();
    late.unmount();

    // Bought while 30 days were the rule.
    await showIn({ status: 'DELIVERED', deliveredAt: '2026-12-01T03:00:00.000Z', returnWindowHours: 720 });
    expect(screen.getByRole('region', NOTICE)).toHaveTextContent('báo shop trong 720 giờ');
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
    expect(dialog.getByText(/phí hủy là 50.000 ₫, số tiền hoàn là 40.000 ₫/)).toBeVisible();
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

  it('shows the rate-limit sentence inline when loading orders answers 429 without a reason', async () => {
    fakeVisitorApi({
      ...ordersOf(orderOf()),
      'GET /api/v1/orders': { status: 429, headers: { 'Retry-After': '60' } },
    });
    show(await OrderHistoryPage(props()));
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    const alert = retry.closest('[role="alert"]');
    expect(alert).toHaveTextContent('Bạn thao tác quá nhiều lần. Vui lòng thử lại sau 1 phút.');
  });

  it('ignores a late 401 from the previous account order refresh after another account signs in', async () => {
    let currentUser = ACCOUNT;
    const otherOrder = orderOf({ id: 35 });
    const accountAOrders = ordersOf(orderOf({ status: 'SHIPPED' }));
    const accountBOrders = ordersOf(otherOrder);
    fakeVisitorApi({
      ...accountAOrders,
      [ME]: () => ({ body: { user: currentUser } }),
      'GET /api/v1/orders': () =>
        currentUser.id === ACCOUNT.id ? accountAOrders['GET /api/v1/orders'] : accountBOrders['GET /api/v1/orders'],
      'GET /api/v1/orders/summary': () =>
        currentUser.id === ACCOUNT.id
          ? accountAOrders['GET /api/v1/orders/summary']
          : accountBOrders['GET /api/v1/orders/summary'],
      [SHIPMENTS]: { body: [shipmentOf()] },
      'GET /api/v1/orders/35/shipments': { body: [] },
      'POST /api/v1/orders/21/shipments/refresh': { body: { refreshed: true } },
    });

    let releaseStaleRefresh: (() => void) | undefined;
    let markRefreshStarted: (() => void) | undefined;
    const refreshStarted = new Promise<void>((resolve) => {
      markRefreshStarted = resolve;
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit): Promise<Response> => {
      const url = typeof target === 'string' ? target : target.url;
      const method = typeof target === 'string' ? (init?.method ?? 'GET') : target.method;
      if (method === 'GET' && new URL(url, globalThis.location.href).pathname === '/api/v1/orders/21') {
        markRefreshStarted?.();
        await new Promise<void>((resolve) => {
          releaseStaleRefresh = resolve;
        });
        return new Response(JSON.stringify({ error: 'Expired', code: 'unauthorized' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      }
      return baseFetch(target, init);
    });

    show(await OrderHistoryPage(props({ order: '21' })));
    expect(await screen.findByText('TEST1')).toBeInTheDocument();
    press('Cập nhật trạng thái mới nhất');
    await refreshStarted;

    currentUser = { ...ACCOUNT, id: 99, firstName: 'Bình', email: 'b@shop.example' };
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByRole('article', { name: /Đơn MU35/ })).toBeInTheDocument();

    await act(async () => {
      releaseStaleRefresh?.();
      await Promise.resolve();
    });
    expect(screen.getByRole('article', { name: /Đơn MU35/ })).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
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

  it('sends the customer back to sign in when loading payment details answers 401', async () => {
    await showOrder(DUE, {
      [PAYMENT]: { status: 401, body: { error: 'Expired', code: 'unauthorized' } },
    });
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/auth/signin?redirect=%2Forder-history');
    });
  });

  it('stops polling and offers retry when reconciling an order payment fails', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T03:10:00.000Z'), toFake: ['Date', 'setInterval', 'clearInterval'] });
    const activePayment = paymentOf({ onlinePayment: true, link: sessionOf().payment })[PAYMENT].body;
    let isFailed = true;
    const { callsOf } = await showOrder(DUE, {
      [PAYMENT]: { body: activePayment },
      [CHECK]: () => (isFailed ? refusal(429, 'TOO_MANY_REQUESTS', { 'Retry-After': '60' }) : { body: activePayment }),
    });

    expect(await screen.findByTitle('Mã VietQR thanh toán')).toBeInTheDocument();
    expect(screen.getByText('Đang chờ thanh toán… Trang tự cập nhật khi nhận được tiền.')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Bạn thao tác quá nhiều lần. Vui lòng thử lại sau 1 phút.');
    expect(screen.queryByText('Đang chờ thanh toán… Trang tự cập nhật khi nhận được tiền.')).not.toBeInTheDocument();
    expect(callsOf(CHECK)).toHaveLength(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(callsOf(CHECK)).toHaveLength(1);

    isFailed = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Đang chờ thanh toán… Trang tự cập nhật khi nhận được tiền.')).toBeInTheDocument();
    expect(callsOf(CHECK)).toHaveLength(2);
  });

  it('sends the customer back to sign in and stops polling when reconciling an order payment answers 401', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T03:10:00.000Z'), toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { callsOf } = await showOrder(DUE, {
      ...paymentOf({ onlinePayment: true, link: sessionOf().payment }),
      [CHECK]: { status: 401, body: { error: 'Expired', code: 'unauthorized' } },
    });

    expect(await screen.findByTitle('Mã VietQR thanh toán')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/auth/signin?redirect=%2Forder-history');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(callsOf(CHECK)).toHaveLength(1);
  });

  it('confirms payment and offers retry instead of a new QR when refreshing the order fails after payment', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T03:10:00.000Z'), toFake: ['Date', 'setInterval', 'clearInterval'] });
    const activePayment = paymentOf({ onlinePayment: true, link: sessionOf().payment })[PAYMENT].body;
    const paidPayment = { ...activePayment, paid: true, link: null, prepaidVnd: 90_000 };
    let summaryCalls = 0;
    const { callsOf } = await showOrder(DUE, {
      ...paymentOf({ onlinePayment: true, link: sessionOf().payment }),
      [CHECK]: { body: paidPayment },
      [ORDER]: { body: orderOf() },
      'GET /api/v1/orders/summary': () => {
        summaryCalls += 1;
        if (summaryCalls === 2) return refusal(500, 'SERVER_ERROR');
        return { body: { all: 1, to_pay: 0, to_ship: 1, shipping: 0, returns: 0 } };
      },
    });

    expect(await screen.findByTitle('Mã VietQR thanh toán')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });

    const message = await screen.findByText('Đã nhận thanh toán nhưng chưa cập nhật được trạng thái đơn hàng.');
    const alert = message.closest('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Hiện mã QR thanh toán' })).not.toBeInTheDocument();
    expect(screen.queryByText('Đơn đang chờ thanh toán qua mã QR.')).not.toBeInTheDocument();
    expect(callsOf(CHECK)).toHaveLength(1);

    fireEvent.click(within(alert as HTMLElement).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Đang chuẩn bị hàng')).toBeInTheDocument();
    expect(
      screen.queryByText('Đã nhận thanh toán nhưng chưa cập nhật được trạng thái đơn hàng.'),
    ).not.toBeInTheDocument();
  });

  it('shows only the remaining deposit as refundable after a COD cancellation', async () => {
    await showOrder({ status: 'CANCELLED', prepaidVnd: 90_000, cancellationFeeVnd: 50_000, refundableVnd: 40_000 });
    expect(await screen.findByText('40.000 ₫ · chờ bạn gửi tài khoản nhận hoàn')).toBeInTheDocument();
    expect(screen.getByText('Phí hủy đơn').parentElement).toHaveTextContent(/50.000\s₫/);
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
