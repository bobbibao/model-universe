import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../src/features/orders/utils/order';
import { orderStepsOf } from '../src/features/orders/utils/order-progress';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { CANCEL_REQUEST, meetingOf, orderOf, orderRow } from './order-fixtures';
import { deliveryOf } from './shipping-fixtures';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const openPage = (path: string, answers: Answers, role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  const calls = stubAdminApi({ 'GET me': () => ({ body: { ...signedIn(role), scopes: ['finance'] } }), ...answers });
  const sentTo = (call: string) => calls.filter((made) => made.call === call);
  return { sentTo, user: userEvent.setup(), ...openAdmin(path) };
};
const openOrder = (order: Order, answers: Answers = {}, role?: 'ADMIN' | 'STAFF') =>
  openPage(
    '/orders/21',
    {
      'GET orders/21': () => ({ body: order }),
      'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
      'GET orders/21/shipments': () => ({ body: deliveryOf() }),
      ...answers,
    },
    role,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the orders', () => {
  const rows = [orderRow(2), orderRow(1, { cancelRequest: CANCEL_REQUEST })];
  const LIST: Answers = {
    'GET orders': () => ({ body: { items: rows, page: 1, perPage: 20, total: 2 } }),
    'GET orders/stats': () => ({
      body: {
        ...{ toConfirm: 1, processing: 2, shipping: 0 },
        ...{ unpaidOrders: 2, receivableVnd: 1_634_000, cancellationRequests: 1 },
      },
    }),
  };

  it('opens order details at the top after scrolling the list on mobile or desktop', async () => {
    const { user, address } = openPage('/orders', {
      ...LIST,
      'GET orders/2': () => ({ body: orderOf({ id: 2 }) }),
      'GET notifications/orders/2': () => ({ body: { alerts: [], customerNotices: [] } }),
      'GET orders/2/shipments': () => ({ body: deliveryOf() }),
    });
    const link = await screen.findByRole('link', { name: 'MU2' });
    const main = screen.getByRole('main');
    main.scrollTop = 150;
    document.documentElement.scrollTop = 200;
    await user.click(link);
    await waitFor(() => {
      expect(address()).toBe('/orders/2');
      // The router changes its address before React shows the page.
      expect(main.scrollTop).toBe(0);
    });
    expect(document.documentElement.scrollTop).toBe(0);
  });

  it('shows what waits for the shop and opens each kind', async () => {
    const { sentTo, user, address } = openPage('/orders?q=an&status=SHIPPED&page=3', LIST);
    const orderLink = await screen.findByRole('link', { name: 'MU2' });
    expect(orderLink).toHaveAttribute('href', '/orders/2');
    expect(orderLink.parentElement).toHaveClass('max-sm:min-h-11');
    expect(orderLink.parentElement).not.toHaveClass('min-h-11');
    const searchInput = screen.getByPlaceholderText('Tìm mã đơn, tên, số điện thoại…');
    expect(searchInput).toHaveValue('an');
    expect(screen.getAllByText('Khách yêu cầu hủy').length).toBeGreaterThan(0);
    expect(sentTo('GET orders')[0]?.search).toContain(
      'page=3&perPage=10&sort=createdAt&direction=desc&q=an&status=SHIPPED',
    );
    await user.click(screen.getByRole('link', { name: /Còn phải thu/ }));
    await waitFor(() => {
      expect(address()).toBe('/orders?attention=unpaid');
      expect(searchInput).toHaveValue('');
    });
  });

  it('shows several states and channels at once', async () => {
    const { sentTo, user, address } = openPage('/orders?status=SHIPPED', LIST);
    await user.click(await screen.findByRole('button', { name: 'Trạng thái đơn: Đang giao' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Chờ xử lý' }));
    await waitFor(() => {
      expect(address()).toBe('/orders?status=PROCESSING&status=SHIPPED');
    });
    expect(sentTo('GET orders').at(-1)?.search).toContain('status=PROCESSING&status=SHIPPED');
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: /^(Bỏ|Xóa).* Đang giao$/ }));
    await waitFor(() => {
      expect(address()).toBe('/orders?status=PROCESSING');
    });
  });

  it('accepts the orders of the page that wait, and names those the server refused', async () => {
    const { sentTo, user } = openPage('/orders?attention=to_confirm', {
      ...LIST,
      'POST orders/confirm': () => ({ body: { confirmed: [], refused: [{ id: 2, reason: 'PREPAYMENT_REQUIRED' }] } }),
    });
    await user.click(await screen.findByRole('button', { name: 'Xác nhận 1 đơn trên trang' }));
    expect(await screen.findByText(/Chưa xác nhận được: MU2/)).toBeInTheDocument();
    expect(sentTo('POST orders/confirm')[0]?.body).toEqual({ orderIds: [2] });
  });

  it('shows each refused order and its Vietnamese reason in a dismissible warning above the list', async () => {
    const { user } = openPage('/orders?attention=to_confirm', {
      ...LIST,
      'GET orders': () => ({
        body: { items: [orderRow(2), orderRow(3)], page: 1, perPage: 20, total: 2 },
      }),
      'POST orders/confirm': () => ({
        body: {
          confirmed: [],
          refused: [
            { id: 2, reason: 'PREPAYMENT_REQUIRED' },
            { id: 3, reason: 'CANCEL_REQUEST_PENDING' },
          ],
        },
      }),
    });
    await user.click(await screen.findByRole('button', { name: 'Xác nhận 2 đơn trên trang' }));
    expect(await screen.findByText('Chưa xác nhận được 2 đơn:')).toBeInTheDocument();
    const lines = screen.getAllByRole('listitem');
    expect(
      lines.some((item) => item.textContent === 'MU2: Khách chưa chuyển khoản trước nên đơn chưa đi tiếp được.'),
    ).toBe(true);
    expect(lines.some((item) => item.textContent === 'MU3: Khách đang yêu cầu hủy. Hãy xử lý yêu cầu hủy trước.')).toBe(
      true,
    );
    await user.click(screen.getByRole('button', { name: 'Đóng cảnh báo' }));
    expect(screen.queryByText('Chưa xác nhận được 2 đơn:')).not.toBeInTheDocument();
  });

  it('offers a retry button when a later list load fails', async () => {
    let attempts = 0;
    const { sentTo, user } = openPage('/orders', {
      ...LIST,
      'GET orders': () => {
        attempts += 1;
        if (attempts === 2) return { status: 500, body: { code: 'internal', message: 'error' } };
        return { body: { items: rows, page: attempts === 1 ? 1 : 2, perPage: 10, total: 25 } };
      },
    });
    expect(await screen.findByRole('link', { name: 'MU2' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Trang 2' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa thực hiện được.');
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(sentTo('GET orders')).toHaveLength(3);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});

describe('one order', () => {
  it('shows how far it is, what it costs and what goes into the box', async () => {
    const gifts = [{ giftId: 4, imageUrl: null, name: 'Móc khóa', quantity: 1 }];
    openOrder(orderOf({ gifts, couponCode: 'WELCOME10', note: 'Gọi trước khi giao' }));
    const steps = within(await screen.findByRole('list', { name: 'Tiến độ đơn' })).getAllByRole('listitem');
    expect(steps.map((step) => step.querySelector('.truncate')?.textContent)).toEqual([
      ...['Đặt hàng', 'Xác nhận', 'Giao hàng', 'Khách nhận'],
    ]);
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
    const sum = within(screen.getByRole('region', { name: 'Số tiền của đơn' }));
    expect(sum.getByText(/^907\.000\s₫$/)).toBeInTheDocument();
    expect(sum.getByText(/^90\.000\s₫$/)).toBeInTheDocument();
    expect(sum.getByText(/^817\.000\s₫$/)).toBeInTheDocument();
    expect(screen.getByText('Quà tặng × 1')).toBeInTheDocument();
    expect(screen.getByText('WELCOME10')).toBeInTheDocument();
    expect(screen.getByText('Gọi trước khi giao')).toBeInTheDocument();
  });

  it.each([
    [{ status: 'CANCELLED', cancelledAt: '2026-12-25T03:00:00.000Z' }, 'Đặt hàng, Đã hủy'],
    [
      { fulfillmentMethod: 'DIRECT_MEETING', meeting: meetingOf('WAITING_FOR_APPOINTMENT') },
      'Đặt hàng, Xác nhận, Hẹn khách, Bàn giao',
    ],
    [{ directSale: { fulfillment: 'HANDOVER', payment: 'CASH' }, status: 'DELIVERED' }, 'Đặt hàng, Bàn giao'],
  ] satisfies [Partial<Order>, string][])('has the steps of its own way (%#)', (values, labels) => {
    expect(
      orderStepsOf(orderOf(values))
        .map(({ label }) => label)
        .join(', '),
    ).toBe(labels);
  });

  it('puts the phone number and the address on the clipboard', async () => {
    const { user } = openOrder(orderOf());
    await user.click(await screen.findByRole('button', { name: 'Sao chép số điện thoại' }));
    expect(await navigator.clipboard.readText()).toBe(orderOf().phone);
    await user.click(screen.getByRole('button', { name: 'Sao chép địa chỉ' }));
    expect(await navigator.clipboard.readText()).toContain(orderOf().address);
  });

  it('says why it cannot be accepted', async () => {
    const { user } = openOrder(orderOf(), {
      'POST orders/confirm': () => ({
        body: { confirmed: [], refused: [{ id: 21, reason: 'CANCEL_REQUEST_PENDING' }] },
      }),
    });
    await user.click(await screen.findByRole('button', { name: 'Xác nhận đơn' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Hãy xử lý yêu cầu hủy trước.');
  });

  it('sends confirmation once on rapid double-click and disables cancelling while busy', async () => {
    let releaseConfirm: (() => void) | undefined;
    const { sentTo } = openOrder(orderOf(), {
      'POST orders/confirm': () => ({ body: { confirmed: [21], refused: [] } }),
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('/orders/confirm')) {
        await new Promise<void>((resolve) => {
          releaseConfirm = resolve;
        });
      }
      return baseFetch(input, init);
    });
    const confirm = await screen.findByRole('button', { name: 'Xác nhận đơn' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Hủy đơn' })).toBeDisabled();
    });
    releaseConfirm?.();
    await waitFor(() => {
      expect(screen.getByText('Đã xác nhận đơn.')).toBeInTheDocument();
    });
    expect(sentTo('POST orders/confirm')).toHaveLength(1);
  });

  it('waits for the upfront transfer and takes one that arrived outside the QR payment once', async () => {
    let failures = 1;
    const { sentTo, user } = openOrder(orderOf({ prepaidVnd: 0 }), {
      'POST orders/21/prepayments': () =>
        failures-- > 0 ? refusal(409, 'PAYMENT_REFERENCE_REUSED') : { body: { prepaidVnd: 90_000 } },
    });
    expect(await screen.findByRole('button', { name: 'Xác nhận đơn' })).toBeDisabled();
    await user.click(screen.getByText('Ghi nhận khoản trả trước'));
    await user.type(screen.getByLabelText(/^Mã giao dịch ngân hàng/), 'FT-MADE-UP-1');
    await user.type(screen.getByLabelText(/^Thông tin đối chiếu/), 'Sao kê');
    const send = screen.getByRole('button', { name: 'Xác nhận đã nhận chuyển khoản' });
    await user.click(send);
    expect(sentTo('POST orders/21/prepayments')).toHaveLength(0);
    await user.click(screen.getByRole('checkbox'));
    await user.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('đã được ghi nhận cho một khoản khác');
    await user.click(send);
    expect(await screen.findByText('Đã ghi nhận khoản tiền.')).toBeInTheDocument();
    const [first, second] = sentTo('POST orders/21/prepayments');
    expect(first?.body).toEqual({
      ...{ kind: 'receipt', amountVnd: 90_000, externalReference: 'FT-MADE-UP-1', reason: 'Sao kê' },
      moneyVerified: true,
    });
    expect(first?.requestKey).toBeTruthy();
    expect(second?.requestKey).toBe(first?.requestKey);
  });

  it('answers a customer who wants to cancel', async () => {
    const { sentTo, user } = openOrder(orderOf({ cancelRequest: CANCEL_REQUEST }), {
      'POST orders/21/cancel-request/reject': () => ({ body: orderOf() }),
      'PUT orders/21/status': () => refusal(409, 'ORDER_IN_TRANSIT'),
    });
    await user.click(await screen.findByRole('button', { name: 'Từ chối yêu cầu' }));
    expect(screen.getByText('Ghi ít nhất 10 ký tự.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Lý do từ chối (gửi cho khách)'), 'Đơn đã được đóng gói');
    await user.click(screen.getByRole('button', { name: 'Từ chối yêu cầu' }));
    expect(await screen.findByText('Đã từ chối và báo khách.')).toBeInTheDocument();
    expect(sentTo('POST orders/21/cancel-request/reject')[0]?.body).toEqual({ note: 'Đơn đã được đóng gói' });

    await user.click(screen.getByRole('button', { name: 'Chấp nhận và hủy đơn' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('status')).toHaveTextContent(/Phí hủy 50\.000\s₫ · Hoàn khách 40\.000\s₫/);
    await user.click(dialog.getByRole('button', { name: 'Hủy đơn' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Đơn vị vận chuyển đã nhận hàng');
    expect(sentTo('PUT orders/21/status')[0]?.body).toEqual({
      ...{ status: 'CANCELLED', reason: 'customer_request', note: '' },
    });
  });

  it('lets staff work on the order, not on its money or its end', async () => {
    openOrder(orderOf({ cancelRequest: CANCEL_REQUEST }), {}, 'STAFF');
    expect(await screen.findByText(/Quản trị viên cần xử lý yêu cầu này/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /[Hh]ủy đơn/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Ghi nhận khoản trả thêm')).not.toBeInTheDocument();
  });

  it('moves an order without a carrier on by hand', async () => {
    const { sentTo, user } = openOrder(orderOf({ fulfillmentMethod: null, paymentPlan: null, upfrontDueVnd: 0 }), {
      'PUT orders/21/status': () => ({ body: orderOf({ status: 'SHIPPED' }) }),
    });
    await user.click(await screen.findByRole('button', { name: 'Chuyển sang Đang giao' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Chuyển sang Đang giao' }));
    await waitFor(() => {
      expect(sentTo('PUT orders/21/status')[0]?.body).toEqual({ status: 'SHIPPED' });
    });
  });

  it('confirms the cash of a delivered order at the exact amount', async () => {
    const order = orderOf({ status: 'DELIVERED', requiresCollectionConfirmation: true });
    const { sentTo, user } = openOrder(order, {
      'POST orders/21/collection': () => ({ body: { prepaidVnd: 90_000 } }),
    });
    expect(await screen.findByLabelText(/^Số tiền thực nhận/)).toBeDisabled();
    await user.type(screen.getByLabelText(/^Mã phiếu thu/), 'COD-MADE-UP-1');
    await user.type(screen.getByLabelText(/^Thông tin đối chiếu/), 'Phiếu của đơn vị vận chuyển');
    await user.click(screen.getByRole('checkbox', { name: /thực nhận đúng số tiền/ }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận đã thu tiền' }));
    expect(await screen.findByText('Đã ghi nhận khoản tiền.')).toBeInTheDocument();
    const [sent] = sentTo('POST orders/21/collection');
    expect(sent?.body).toEqual({
      ...{ amountVnd: 817_000, externalReference: 'COD-MADE-UP-1', reason: 'Phiếu của đơn vị vận chuyển' },
      moneyVerified: true,
    });
    expect(sent?.requestKey).toBeTruthy();
  });
});

describe('an order the customer collects', () => {
  it('agrees on the time the customer asked for last, on the clock of the shop', async () => {
    const changeRequest = { address: '9 Đường Mẫu', city: 'Hà Nội', date: '2026-12-28', slot: '09-12' };
    const { sentTo, user } = openOrder(
      orderOf({ fulfillmentMethod: 'DIRECT_MEETING', meeting: meetingOf('CHANGE_REQUESTED', { changeRequest }) }),
      { 'POST orders/21/meeting/confirm': () => ({ status: 204 }) },
    );
    expect(await screen.findByText('28/12/2026, 9h – 12h')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xác nhận lịch hẹn và báo khách' }));
    await waitFor(() => {
      expect(sentTo('POST orders/21/meeting/confirm')[0]?.body).toEqual({
        ...{ address: '9 Đường Mẫu, Hà Nội', at: '2026-12-28T02:00:00.000Z' },
      });
    });
  });

  it('hands the goods over for the code and the rest of the money', async () => {
    const meeting = meetingOf('APPOINTMENT_CONFIRMED', { confirmedAt: '2026-12-26T08:00:00.000Z' });
    const { sentTo, user } = openOrder(orderOf({ fulfillmentMethod: 'DIRECT_MEETING', meeting }), {
      'POST orders/21/handover': () => refusal(409, 'HANDOVER_CODE'),
    });
    const send = await screen.findByRole('button', { name: 'Hoàn tất bàn giao' });
    await user.type(screen.getByLabelText(/^Mã nhận hàng của khách/), '123456');
    await user.click(screen.getByRole('checkbox', { name: /Khách đã kiểm tra/ }));
    await user.click(send);
    expect(sentTo('POST orders/21/handover')).toHaveLength(0);
    await user.click(screen.getByRole('checkbox', { name: /Tôi đã nhận đủ 817\.000/ }));
    await user.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã nhận hàng không đúng');
    expect(sentTo('POST orders/21/handover')[0]?.body).toEqual({
      ...{ handoverCode: '123456', itemsChecked: true, note: null },
      ...{ amountVnd: 817_000, moneyVerified: true, paymentMethod: 'cash', externalReference: null },
    });
  });
});

describe('the messages of an order', () => {
  const AT = '2026-12-24T02:00:00.000Z';
  const FAILED = {
    ...{ id: 8, channel: 'email', recipient: 'an@test.example', status: 'failed', attemptCount: 5, sentAt: null },
    lastError: 'The mail server did not take the message (EENVELOPE).',
  };
  const SENT = { status: 'sent', attemptCount: 1, lastError: null };
  const notice = { id: 1, kind: 'order_confirmed', entityId: 21, details: {}, readAt: null, createdAt: AT };
  const alert = {
    ...{ id: 1, kind: 'order_placed', orderId: 21, title: 'Đơn mới', content: 'Khách: An', status: 'open' },
    ...{ resolvedByUserId: null, createdAt: '2026-12-24T01:00:00.000Z' },
    deliveries: [
      { ...SENT, id: 5, channel: 'telegram', recipient: 'MU Đơn hàng', sentAt: '2026-12-24T01:00:03.000Z' },
      { ...SENT, id: 6, channel: 'email', recipient: 'bao@test.example', sentAt: '2026-12-24T18:00:00.000Z' },
      { ...SENT, id: 7, channel: 'push', recipient: null, sentAt: '2026-12-24T01:00:03.000Z' },
    ],
  };
  const messages: Answers = {
    'GET notifications/orders/21': () => ({
      body: { alerts: [alert], customerNotices: [{ ...notice, deliveries: [FAILED] }] },
    }),
  };

  it('tell what the shop and the customer heard, and a lost one is sent again', async () => {
    const { sentTo, user } = openOrder(orderOf(), {
      ...messages,
      'PUT notifications/deliveries/8/retry': () => ({ body: { ...FAILED, status: 'pending' } }),
    });
    expect(await screen.findByRole('heading', { name: 'Thông báo của đơn (2)' })).toBeInTheDocument();
    expect(screen.getByText('Đặt hàng thành công')).toBeInTheDocument();
    expect(screen.getByText(/Báo cho khách · chưa đọc/)).toBeInTheDocument();
    expect(screen.getByText('Báo cho cửa hàng · xem nội dung')).toBeInTheDocument();
    const [toShop, toCustomer] = screen.getAllByRole('list', { name: 'Nơi nhận' }).map((list) => within(list));
    // The day stands there only when it is not the day of the notice.
    expect(toShop?.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      'Nhóm Telegram MU Đơn hàngĐã gửi 08:00',
      'bao@test.exampleĐã gửi 01:00 25/12/2026',
      'Trình duyệt của kháchĐã gửi 08:00',
    ]);
    expect(toCustomer?.getByRole('listitem')).toHaveTextContent(
      'an@test.exampleGửi lỗiGửi lạiMáy chủ email từ chối địa chỉ này. Hãy kiểm tra địa chỉ rồi gửi lại.',
    );
    await user.click(screen.getByRole('button', { name: 'Gửi lại' }));
    await waitFor(() => {
      expect(sentTo('PUT notifications/deliveries/8/retry')).toHaveLength(1);
    });
  });

  it('keeps retry disabled on rapid double-click until the first request settles', async () => {
    let releaseRetry: (() => void) | undefined;
    const { sentTo } = openOrder(orderOf(), {
      ...messages,
      'PUT notifications/deliveries/8/retry': () => ({ body: { ...FAILED, status: 'pending' } }),
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('/deliveries/8/retry')) {
        await new Promise<void>((resolve) => {
          releaseRetry = resolve;
        });
      }
      return baseFetch(input, init);
    });
    const retryButton = await screen.findByRole('button', { name: 'Gửi lại' });
    fireEvent.click(retryButton);
    fireEvent.click(retryButton);
    await waitFor(() => {
      expect(retryButton).toBeDisabled();
    });
    releaseRetry?.();
    await waitFor(() => {
      expect(screen.getByText('Tin sẽ được gửi lại sau ít giây.')).toBeInTheDocument();
    });
    expect(sentTo('PUT notifications/deliveries/8/retry')).toHaveLength(1);
  });

  it('are only read by staff', async () => {
    openOrder(orderOf(), messages, 'STAFF');
    expect(await screen.findByText('Đặt hàng thành công')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi lại' })).not.toBeInTheDocument();
  });
});
