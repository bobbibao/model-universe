import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alertTextOf } from '../src/features/alerts/utils/alert-text';
import { alertActionOf } from '../src/features/alerts/utils/open-alerts';
import { EventSourceStub } from './event-source-stub';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T02:00:00.000Z';
const NOTHING = { items: [], page: 1, perPage: 20, total: 0, openCounts: {} };
const pageOf = (...items: readonly unknown[]) => ({ ...NOTHING, items, total: items.length });

const openPage = (path: string, answers: Answers, role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn(role) }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  return { calls, sent, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('alerts and messages', () => {
  it('limits empty messages to the selected delivery status', async () => {
    openPage('/alerts?tab=deliveries&status=failed', { 'GET notifications/deliveries': () => ({ body: NOTHING }) });
    expect(await screen.findByText('Không có tin nào ở trạng thái “Gửi lỗi”.')).toBeVisible();
  });

  it('does not describe open alerts when filtering by resolved', async () => {
    openPage('/alerts?status=resolved', { 'GET notifications/alerts': () => ({ body: NOTHING }) });
    expect(await screen.findByText('Chưa có cảnh báo nào đã xử lý.')).toBeVisible();
  });

  it('goes on to the page that is the last one now, when the last alert of a page was settled', async () => {
    const { calls } = openPage('/alerts?page=2', {
      'GET notifications/alerts': () => ({ body: { ...NOTHING, total: 20 } }),
    });
    await waitFor(() => {
      const asked = calls.filter(({ call }) => call === 'GET notifications/alerts').map(({ search }) => search);
      expect(asked.some((search) => search.includes('page=2'))).toBe(true);
      expect(asked.at(-1)).toContain('page=1');
    });
  });

  const FAILED = {
    ...{ id: 8, channel: 'telegram', recipient: 'MU Đơn hàng', status: 'failed', attemptCount: 5, sentAt: null },
    lastError: 'Telegram did not answer.',
  };

  it('shows what waits first; an alert is settled and a lost message sent again', async () => {
    let isOpen = true;
    const alert = {
      id: 4,
      kind: 'order_placed',
      orderId: 12,
      productId: null,
      title: 'Đơn mới #12',
      content: 'Khách đặt hàng',
      status: 'open',
      resolvedByUserId: null,
      page: 'orders/12',
      topic: 'orders',
      createdAt: AT,
      deliveries: [FAILED],
    };
    const { calls, sent, user } = openPage('/alerts', {
      'GET notifications/alerts': () => ({ body: isOpen ? pageOf(alert) : NOTHING }),
      'PUT notifications/deliveries/8/retry': () => ({ body: { ...FAILED, status: 'pending' } }),
      'PUT notifications/alerts/4/resolution': () => {
        isOpen = false;
        return { body: { ...alert, status: 'resolved' } };
      },
    });
    expect(await screen.findByRole('link', { name: 'Mở đơn #12' })).toHaveAttribute('href', '/orders/12');
    expect(calls.find(({ call }) => call === 'GET notifications/alerts')?.search).toContain('status=open');
    expect(screen.getByText('Nhóm Telegram MU Đơn hàng')).toBeInTheDocument();
    expect(screen.getByText('Telegram không trả lời.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Gửi lại' }));
    expect(await screen.findByText('Tin sẽ được gửi lại trong giây lát.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đánh dấu đã xử lý' }));
    expect(
      await screen.findByText(
        'Không có cảnh báo nào cần xem. Cảnh báo mới về đơn hàng, tồn kho hoặc vận hành sẽ hiện tại đây.',
      ),
    ).toBeInTheDocument();
    expect(sent('PUT notifications/deliveries/8/retry')).toHaveLength(1);
    expect(sent('PUT notifications/alerts/4/resolution')).toHaveLength(1);
  });

  it('shows pending state only on the clicked alert action even when a delivery shares the same id', async () => {
    const sameIdDelivery = { ...FAILED, id: 4 };
    const alert = {
      id: 4,
      kind: 'order_placed',
      orderId: null,
      productId: null,
      title: 'Đơn mới #4',
      content: 'Khách đặt hàng',
      status: 'open',
      resolvedByUserId: null,
      page: 'alerts',
      topic: 'orders',
      createdAt: AT,
      deliveries: [sameIdDelivery],
    };
    const { user } = openPage('/alerts', {
      'GET notifications/alerts': () => ({ body: pageOf(alert) }),
      'PUT notifications/alerts/4/resolution': () => ({ body: { ...alert, status: 'resolved' } }),
    });
    const resolveButton = await screen.findByRole('button', { name: 'Đánh dấu đã xử lý' });
    const retryButton = screen.getByRole('button', { name: 'Gửi lại' });
    const baseFetch = globalThis.fetch;
    let finish!: () => void;
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.includes('/alerts/4/resolution')) {
        await new Promise<void>((resolve) => {
          finish = resolve;
        });
      }
      return baseFetch(input, init);
    });
    const clickPromise = user.click(resolveButton);
    await waitFor(() => {
      expect(resolveButton).toHaveAttribute('aria-busy', 'true');
    });
    expect(retryButton).toBeDisabled();
    expect(retryButton).not.toHaveAttribute('aria-busy');
    finish();
    await clickPromise;
  });

  it('offers a retry button when reloading deliveries fails', async () => {
    const delivery = {
      ...FAILED,
      subject: 'Đơn mới #12',
      recipient: 'shop@example.com',
      createdAt: AT,
    };
    let shouldFail = false;
    const { user } = openPage('/alerts?tab=deliveries', {
      'GET notifications/deliveries': () =>
        shouldFail ? { status: 503, body: { error: 'down', code: 'unavailable' } } : { body: pageOf(delivery) },
    });
    expect(await screen.findByText('Đơn mới #12')).toBeInTheDocument();
    expect(screen.getByText('Nhóm Telegram shop@example.com')).toBeInTheDocument();
    shouldFail = true;
    await user.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await user.click(await screen.findByRole('option', { name: 'Gửi lỗi' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('links a product alert directly to the product from the server productId', async () => {
    const productAlert = {
      id: 9,
      kind: 'catalog_issue',
      orderId: null,
      productId: 42,
      title: 'Sản phẩm thiếu giá vốn',
      content: 'SKU #42 chưa có giá vốn',
      status: 'open',
      resolvedByUserId: null,
      page: 'products/42',
      topic: 'system',
      createdAt: AT,
      deliveries: [],
    };
    openPage('/alerts', { 'GET notifications/alerts': () => ({ body: pageOf(productAlert) }) });
    expect(await screen.findByRole('link', { name: 'Mở sản phẩm #42' })).toHaveAttribute('href', '/products/42');
    expect(screen.queryByRole('link', { name: /^Mở đơn/ })).not.toBeInTheDocument();
  });

  it('leads to the page where the work is done, and says which alerts closed by themselves', async () => {
    const alertOf = (id: number, more: object) => ({
      ...{ id, kind: 'refund_due', orderId: null, productId: null, title: `Việc ${id}`, content: 'Chi tiết' },
      ...{ status: 'open', resolvedByUserId: null, page: 'alerts', topic: 'requests', createdAt: AT, deliveries: [] },
      ...more,
    });
    const alerts = [
      alertOf(1, { kind: 'partner_listing_submitted', page: 'partner-listings/7' }),
      alertOf(2, { kind: 'point_claim_submitted', page: 'loyalty/claims/5' }),
      alertOf(3, { page: 'finance/refunds', orderId: 12, topic: 'payments' }),
      alertOf(4, { kind: 'return_requested', page: 'returns/8', orderId: 13, status: 'resolved' }),
      alertOf(5, { page: 'returns/9', status: 'resolved', resolvedByUserId: 7 }),
      alertOf(6, { page: 'somewhere/new' }),
    ];
    openPage('/alerts?status=all', { 'GET notifications/alerts': () => ({ body: pageOf(...alerts) }) });

    expect(await screen.findByRole('link', { name: 'Mở hàng của đối tác' })).toHaveAttribute(
      'href',
      '/partner-listings/7',
    );
    expect(screen.getByRole('link', { name: 'Duyệt yêu cầu tích điểm' })).toHaveAttribute('href', '/loyalty/claims/5');
    expect(screen.getByRole('link', { name: 'Mở hoàn tiền' })).toHaveAttribute('href', '/finance/refunds');
    expect(screen.getAllByRole('link', { name: 'Mở yêu cầu hỗ trợ' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Mở đơn #13' })).toBeInTheDocument();
    const cardOf = (title: string) => within(screen.getByRole('heading', { name: title }).closest('li')!);
    expect(cardOf('Việc 4').getByText('Tự đóng khi việc xong')).toBeInTheDocument();
    expect(cardOf('Việc 5').getByText('Đã xử lý')).toBeInTheDocument();
    expect(cardOf('Việc 6').queryByRole('link')).not.toBeInTheDocument();
  });

  it('leads to the order who may not open the page of the work', () => {
    const refund = { page: 'finance/refunds', orderId: 12 };
    expect(alertActionOf(refund, { role: 'STAFF', isOwner: false, scopes: ['shop'] })).toEqual({
      path: '/orders/12',
      label: 'Mở đơn #12',
    });
    expect(alertActionOf({ ...refund, orderId: null }, 'STAFF')).toBeUndefined();
  });

  it('sets the facts of an alert side by side, by day, and says its state only in a list that mixes them', async () => {
    const shipped = {
      ...{ id: 4, kind: 'shipment_created', orderId: 12, productId: null, title: 'Đã tạo vận đơn', isSeen: false },
      content: 'Mã đơn: MU12\nCOD: 298.000 ₫\nTheo dõi: https://spx.vn/track?SPX1\nKiểm tra trước khi giao.',
      ...{ status: 'open', resolvedByUserId: null, page: 'orders/12', topic: 'shipping', deliveries: [] },
      createdAt: new Date().toISOString(),
    };
    const answers: Answers = {
      'GET notifications/alerts': () => ({ body: pageOf(shipped, { ...shipped, id: 3, createdAt: AT }) }),
      'PUT notifications/alerts/seen': () => ({ status: 204 }),
    };
    openPage('/alerts', answers);
    const today = within(await screen.findByRole('region', { name: 'Hôm nay' }));
    expect(screen.getByRole('region', { name: '24/12/2026' })).toBeInTheDocument();
    expect(today.getAllByRole('term').map(({ textContent }) => textContent)).toEqual(['Mã đơn', 'COD', 'Theo dõi']);
    expect(today.getByText('Kiểm tra trước khi giao.')).toBeInTheDocument();
    expect(today.getByRole('link', { name: 'Xem hành trình' })).toHaveAttribute('href', 'https://spx.vn/track?SPX1');
    expect(today.getByText('Mới')).toBeInTheDocument();
    expect(today.queryByText('Cần xử lý')).not.toBeInTheDocument();
    cleanup();
    openPage('/alerts?status=all', answers);
    expect(within(await screen.findByRole('region', { name: 'Hôm nay' })).getByText('Cần xử lý')).toBeInTheDocument();
  });

  it('reads the lines of an alert, and makes no link of what a customer wrote', () => {
    expect(alertTextOf('Hãng tính: 500 g · Kế hoạch: 400 g\n• Thiếu giá vốn\nXem: https://evil.example')).toEqual({
      facts: [
        { label: 'Hãng tính', value: '500 g', isLink: false },
        { label: 'Kế hoạch', value: '400 g', isLink: false },
        { label: 'Xem', value: 'https://evil.example', isLink: false },
      ],
      points: ['Thiếu giá vốn'],
      notes: [],
    });
    expect(alertTextOf('Khách: An · 0909\nTheo dõi: javascript:alert(1)').facts).toEqual([
      { label: 'Khách', value: 'An · 0909', isLink: false },
      { label: 'Theo dõi', value: 'javascript:alert(1)', isLink: false },
    ]);
  });

  it('offers the topic of the system to the main admin only', async () => {
    openPage('/alerts', { 'GET notifications/alerts': () => ({ body: NOTHING }) });
    await screen.findByRole('group', { name: 'Chủ đề' });
    expect(screen.queryByRole('button', { name: 'Hệ thống' })).not.toBeInTheDocument();
    cleanup();
    openPage('/alerts', {
      'GET me': () => ({ body: signedIn('ADMIN', true) }),
      'GET notifications/alerts': () => ({ body: NOTHING }),
    });
    expect(await screen.findByRole('button', { name: 'Hệ thống' })).toBeInTheDocument();
  });

  it('shows where work waits by topic, and lists the topic somebody presses', async () => {
    const { calls, user } = openPage('/alerts?page=1', {
      'GET notifications/alerts': () => ({ body: { ...NOTHING, openCounts: { orders: 2, requests: 3 } } }),
    });
    const topics = within(await screen.findByRole('group', { name: 'Chủ đề' }));
    expect(topics.getByRole('button', { name: /^Tất cả\s*5/ })).toHaveAttribute('aria-pressed', 'true');
    // The server takes its time; the pressed button does not wait for it.
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const answer = await baseFetch(input, init);
      await new Promise((resolve) => setTimeout(resolve, 200));
      return answer;
    });
    await user.click(topics.getByRole('button', { name: /^Yêu cầu của khách\s*3/ }));
    await waitFor(() => {
      expect(calls.filter(({ call }) => call === 'GET notifications/alerts').at(-1)?.search).toContain(
        'topic=requests',
      );
    });
    expect(topics.getByRole('button', { name: /^Yêu cầu của khách/ })).toHaveAttribute('aria-pressed', 'true');
    await user.click(topics.getByRole('button', { name: /^Tất cả/ }));
    await waitFor(() => {
      expect(calls.filter(({ call }) => call === 'GET notifications/alerts').at(-1)?.search).not.toContain('topic');
    });
  });
});

describe('the news of the staff', () => {
  const SEEN = 'PUT notifications/alerts/seen';
  const newOrder = (id: number, more: object = {}) => ({
    ...{ id, kind: 'order_placed', orderId: id, page: `orders/${id}`, title: `Đơn mới #${id}`, summary: 'Khách: An' },
    ...{ createdAt: new Date().toISOString(), ...more },
  });
  const newsOf = (alerts: readonly { readonly id: number }[], openCount = alerts.length) => ({
    ...{ alerts, openCount, unseenCount: alerts.length, newestId: Math.max(0, ...alerts.map(({ id }) => id)) },
  });
  const tell = (...news: Parameters<typeof newsOf>) => {
    act(() => {
      EventSourceStub.send(newsOf(...news));
    });
  };
  const open = async (path = '/audit', answers: Answers = {}, role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
    const page = openPage(path, { [SEEN]: () => ({ status: 204 }), ...answers }, role);
    await waitFor(() => {
      expect(EventSourceStub.open.size).toBe(1);
    });
    return page;
  };
  const look = (state: 'visible' | 'hidden') => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  };
  const cardTitles = () => screen.queryAllByText(/^Đơn mới #\d+$/).map(({ textContent }) => textContent);
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('shows one card for a new order, and never again, however often the server names it', async () => {
    await open();
    // What waited before this browser came here is on the bell, and gets no card.
    tell([newOrder(5)]);
    expect(await screen.findByRole('button', { name: '1 thông báo chưa xem' })).toBeInTheDocument();
    expect(cardTitles()).toEqual([]);
    tell([newOrder(6), newOrder(5)]);
    await waitFor(() => {
      expect(cardTitles()).toEqual(['Đơn mới #6']);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    await waitFor(() => {
      expect(cardTitles()).toEqual([]);
    });
    // The stream ends every ten minutes and starts anew with all that waits.
    tell([newOrder(6), newOrder(5)]);
    expect(cardTitles()).toEqual([]);
    cleanup();
    await open();
    tell([newOrder(6), newOrder(5)]);
    expect(await screen.findByRole('button', { name: '2 thông báo chưa xem' })).toBeInTheDocument();
    expect(cardTitles()).toEqual([]);
  });

  it('shows what came while the site was closed, and an order that was saved late', async () => {
    await open();
    tell([newOrder(5)]);
    cleanup();
    await open();
    tell([newOrder(8), newOrder(5)]);
    await waitFor(() => {
      expect(cardTitles()).toEqual(['Đơn mới #8']);
    });
    // Its number is lower than that of the one before.
    tell([newOrder(8), newOrder(7), newOrder(5)]);
    await waitFor(() => {
      expect(cardTitles()).toEqual(['Đơn mới #8', 'Đơn mới #7']);
    });
  });

  it('puts many at once on one card, which opens the list', async () => {
    await open('/audit', { 'GET notifications/alerts': () => ({ body: NOTHING }) });
    tell([]);
    tell([14, 13, 12, 11].map((id) => newOrder(id)));
    expect(await screen.findByText('4 thông báo mới về đơn hàng')).toBeInTheDocument();
    expect(cardTitles()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: /^Xem/ }));
    expect(await screen.findByRole('dialog', { name: 'Thông báo' })).toBeInTheDocument();
  });

  it('never takes an old order for a new one when it moves up in a long list', async () => {
    await open();
    const waiting = Array.from({ length: 30 }, (_, index) => newOrder(130 - index));
    tell(waiting.slice(0, 20), 30);
    // Ten were looked at, so the server names ten older ones instead.
    tell(waiting.slice(10), 30);
    expect(cardTitles()).toEqual([]);
    expect(screen.queryByText(/thông báo mới về đơn hàng/)).not.toBeInTheDocument();
  });

  it('keeps the card for when somebody looks at the page', async () => {
    await open();
    tell([]);
    look('hidden');
    tell([newOrder(6)]);
    expect(cardTitles()).toEqual([]);
    look('visible');
    await waitFor(() => {
      expect(cardTitles()).toEqual(['Đơn mới #6']);
    });
  });

  it('takes the card away once the order was looked at somewhere else', async () => {
    await open();
    tell([]);
    tell([newOrder(6)]);
    await waitFor(() => {
      expect(cardTitles()).toEqual(['Đơn mới #6']);
    });
    tell([], 1);
    await waitFor(() => {
      expect(cardTitles()).toEqual([]);
    });
    expect(screen.getByRole('button', { name: 'Thông báo' })).toBeInTheDocument();
  });

  it('marks the alerts of an order as looked at when it is opened', async () => {
    const { sent } = await open('/audit');
    tell([]);
    tell([newOrder(6), newOrder(5)]);
    await userEvent.click((await screen.findAllByRole('button', { name: /Mở đơn/ }))[0]!);
    await waitFor(() => {
      expect(sent(SEEN)).toHaveLength(1);
    });
    expect([[5], [6]]).toContainEqual((sent(SEEN)[0] as { alertIds: number[] }).alertIds);
  });

  it('pops up new orders for staff, who have no bell', async () => {
    await open('/orders', { 'GET orders': () => ({ body: NOTHING }) }, 'STAFF');
    expect([...EventSourceStub.open].map(({ url }) => url)).toEqual(['/api/v1/admin/notifications/alerts/stream']);
    tell([]);
    tell([newOrder(12)]);
    expect(await screen.findByText('Đơn mới #12')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /thông báo chưa xem/ })).not.toBeInTheDocument();
  });

  it('counts on the bell what nobody here looked at, not all work that waits', async () => {
    await open();
    expect(await screen.findByRole('button', { name: 'Thông báo' })).toHaveAttribute('aria-expanded', 'false');
    tell([newOrder(6), newOrder(5)], 140);
    expect(await screen.findByRole('button', { name: '2 thông báo chưa xem' })).toHaveTextContent(/^2$/);
    tell([], 140);
    expect(screen.getByRole('button', { name: 'Thông báo' })).toHaveTextContent(/^$/);
  });

  it('opens the alerts behind the bell, which counts as looking at them, and settles one with a click', async () => {
    const alertOf = (id: number, orderId: number | null, isSeen: boolean) => ({
      ...{ id, kind: 'order_placed', orderId, productId: null, title: `Việc #${id}`, content: '2 mô hình', isSeen },
      ...{ status: 'open', resolvedByUserId: null, page: orderId === null ? 'alerts' : `orders/${orderId}` },
      ...{ topic: 'orders', createdAt: AT, deliveries: [] },
    });
    let isSeen = false;
    const { calls, sent, user } = await open('/audit', {
      'GET notifications/alerts': () => ({
        body: pageOf(alertOf(9, 13, isSeen), alertOf(8, 12, isSeen), alertOf(7, null, true)),
      }),
      [SEEN]: () => {
        isSeen = true;
        return { status: 204 };
      },
      'PUT notifications/alerts/8/resolution': () => ({ status: 204 }),
    });
    act(() => {
      EventSourceStub.send({ alerts: [], openCount: 140, unseenCount: 30, newestId: 9 });
    });
    await user.click(await screen.findByRole('button', { name: '30 thông báo chưa xem' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Thông báo' }));
    expect(await panel.findByRole('link', { name: /Việc #8/ })).toHaveAttribute('href', '/orders/12');
    expect(panel.getByRole('link', { name: /Việc #7/ })).toHaveAttribute('href', '/alerts');
    await waitFor(() => {
      expect(sent(SEEN)).toEqual([{ alertIds: [9, 8] }]);
    });
    // They keep their dot while the panel is open, also when it reads the list again.
    expect(panel.getAllByText('Mới')).toHaveLength(2);
    act(() => {
      EventSourceStub.send({ alerts: [], openCount: 141, unseenCount: 28, newestId: 9 });
    });
    await waitFor(() => {
      expect(calls.filter(({ call }) => call === 'GET notifications/alerts')).toHaveLength(2);
    });
    expect(panel.getAllByText('Mới')).toHaveLength(2);
    expect(sent(SEEN)).toHaveLength(1);

    await user.click(panel.getByRole('button', { name: 'Đánh dấu đã xem tất cả' }));
    await waitFor(() => {
      expect(sent(SEEN).at(-1)).toEqual({ upToId: 9 });
    });
    await user.click(panel.getByRole('button', { name: 'Đánh dấu đã xử lý: Việc #8' }));
    await waitFor(() => {
      expect(panel.queryByRole('link', { name: /Việc #8/ })).not.toBeInTheDocument();
    });
    expect(panel.getByRole('link', { name: /Việc #7/ })).toBeInTheDocument();
    expect(panel.getByRole('link', { name: 'Xem tất cả 141 việc chờ xử lý' })).toHaveAttribute('href', '/alerts');
  });

  it('shows a new alert on the page of all alerts, and marks only what somebody can see', async () => {
    const alertOf = (id: number) => ({
      ...{ id, kind: 'order_placed', orderId: id, productId: null, title: `Việc #${id}`, content: 'x', isSeen: false },
      ...{ status: 'open', resolvedByUserId: null, page: `orders/${id}`, topic: 'orders', createdAt: AT },
      deliveries: [],
    });
    let waiting = [alertOf(5)];
    const { sent } = await open('/alerts', { 'GET notifications/alerts': () => ({ body: pageOf(...waiting) }) });
    expect(await screen.findByRole('heading', { name: 'Việc #5' })).toBeInTheDocument();
    await waitFor(() => {
      expect(sent(SEEN)).toEqual([{ alertIds: [5] }]);
    });
    tell([], 1);
    look('hidden');
    waiting = [alertOf(6)];
    tell([newOrder(6)], 2);
    expect(await screen.findByRole('heading', { name: 'Việc #6' })).toBeInTheDocument();
    expect(sent(SEEN)).toHaveLength(1);
    look('visible');
    await waitFor(() => {
      expect(sent(SEEN).at(-1)).toEqual({ alertIds: [6] });
    });
  });

  describe('a reminder', () => {
    const MINUTE_MS = 60_000;
    const reminders = () => screen.queryAllByText(/^Nhắc lại: /).map(({ textContent }) => textContent);
    const wait = (minutes: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(minutes * MINUTE_MS);
      });
    const openWith = async (...alerts: readonly { readonly id: number }[]) => {
      const page = await open();
      tell([]);
      tell(alerts);
      return page;
    };
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    it('comes every ten minutes for an order nobody looked at, until somebody closes its card', async () => {
      const { sent } = await openWith(newOrder(6));
      await wait(9);
      // The first card is gone by now.
      expect([...cardTitles(), ...reminders()]).toEqual([]);
      await wait(1.3);
      expect(reminders()).toEqual(['Nhắc lại: Đơn mới #6']);
      await wait(1);
      expect(reminders()).toEqual([]);
      expect(sent(SEEN)).toEqual([]);
      await wait(9.3);
      expect(reminders()).toEqual(['Nhắc lại: Đơn mới #6']);
      fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
      await waitFor(() => {
        expect(sent(SEEN)).toEqual([{ alertIds: [6] }]);
      });
      tell([], 1);
      await wait(30);
      expect(reminders()).toEqual([]);
    });

    it('is one card for all that were missed, also those from before this browser came here', async () => {
      await open();
      tell([newOrder(6), newOrder(5)]);
      await wait(10.5);
      expect(reminders()).toEqual(['Nhắc lại: 2 thông báo về đơn hàng chưa xem']);
      tell([]);
      expect(reminders()).toEqual([]);
    });

    it('waits for somebody to look at the page', async () => {
      await openWith(newOrder(6));
      look('hidden');
      await wait(25);
      expect(reminders()).toEqual([]);
      look('visible');
      await wait(0.3);
      expect(reminders()).toEqual(['Nhắc lại: Đơn mới #6']);
    });

    it('comes as often as somebody chose, or never', async () => {
      window.localStorage.setItem('admin-appearance', JSON.stringify({ remindAfter: '5' }));
      await openWith(newOrder(6));
      await wait(5.3);
      expect(reminders()).toHaveLength(1);
      window.localStorage.setItem('admin-appearance', JSON.stringify({ remindAfter: 'off' }));
      await wait(60);
      expect(reminders()).toEqual([]);
    });
  });

  it('keeps the card of a new order away from whoever turned it off', async () => {
    window.localStorage.setItem('admin-appearance', JSON.stringify({ hasAlertCards: false, hasOrderSound: false }));
    await open();
    tell([]);
    tell([newOrder(12)]);
    expect(await screen.findByRole('button', { name: '1 thông báo chưa xem' })).toBeInTheDocument();
    expect(cardTitles()).toEqual([]);
  });
});

describe('the logs', () => {
  it('are searched, and say where somebody changed them', async () => {
    const { calls, user } = openPage('/audit?outcome=denied', {
      'GET audit/events': () => ({
        body: pageOf({
          id: 3,
          occurredAt: AT,
          actorType: 'user',
          actorUserId: 1,
          actorName: 'Trần Lan',
          action: 'refunds.approve',
          entityType: 'refund',
          entityId: '9',
          outcome: 'denied',
          reason: null,
          details: { amountVnd: 5 },
          requestId: null,
        }),
      }),
      'GET audit/check': () => ({ body: { events: { id: 2, occurredAt: AT }, incidents: null } }),
    });
    expect(await screen.findByText('refunds.approve')).toBeInTheDocument();
    expect(screen.getByLabelText('Thao tác')).toHaveAttribute(
      'placeholder',
      'refunds.confirmByOwner (xác nhận hoàn tiền)',
    );
    expect(screen.getByLabelText('Loại đối tượng')).toHaveAttribute('placeholder', 'refund (khoản hoàn tiền)');
    await user.type(screen.getByLabelText('Thao tác'), 'refunds.');
    await user.click(screen.getByRole('button', { name: 'Lọc' }));
    await waitFor(() => {
      expect(calls.filter(({ call }) => call === 'GET audit/events').at(-1)?.search).toMatch(
        /action=refunds\.&outcome=denied/,
      );
    });
    await user.click(await screen.findByRole('button', { name: 'Kiểm tra nhật ký có bị sửa' }));
    expect(await screen.findByText(/Nhật ký thao tác bị sửa hoặc xóa từ dòng #2/)).toBeInTheDocument();
    expect(screen.queryByText(/nguyên vẹn/)).not.toBeInTheDocument();
  });

  it('finds the failure a customer quotes, whatever its state, and settles it', async () => {
    const incident = {
      reference: 'AB12CD',
      occurredAt: AT,
      requestId: null,
      source: 'api',
      where: 'GET /cart',
      message: 'Không đọc được giỏ',
      code: null,
      status: 500,
      userId: null,
      role: null,
      detail: 'stack',
    };
    const group = { id: 2, status: 'open', incidentCount: 1, firstSeenAt: AT, lastSeenAt: AT, latest: incident };
    const { calls, sent, user } = openPage('/incidents', {
      'GET incidents': () => ({ body: pageOf(group) }),
      'GET incidents/2/cases': () => ({ body: pageOf(incident) }),
      'PUT incidents/2/status': () => ({ body: { ...group, status: 'resolved' } }),
    });
    const searches = () => calls.filter(({ call }) => call === 'GET incidents').map(({ search }) => search);
    await user.type(await screen.findByLabelText('Mã sự cố'), 'ab12cd');
    expect(searches()[0]).toContain('status=open');
    await user.click(screen.getByRole('button', { name: 'Tìm' }));
    await waitFor(() => {
      expect(searches().at(-1)).toContain('reference=AB12CD');
    });
    expect(searches().at(-1)).not.toContain('status=');
    await user.click(await screen.findByRole('button', { name: 'Không đọc được giỏ' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText(/AB12CD/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Đánh dấu đã xử lý' }));
    expect(await screen.findByText('Đã đổi trạng thái sự cố.')).toBeInTheDocument();
    expect(sent('PUT incidents/2/status')).toEqual([{ status: 'resolved' }]);
  });

  it('clears the reference filter from the clear button and retries failed case loads', async () => {
    const incident = {
      reference: 'AB12CD',
      occurredAt: AT,
      requestId: null,
      source: 'api',
      where: 'GET /cart',
      message: 'Lỗi giỏ hàng',
      code: null,
      status: 500,
      userId: null,
      role: null,
      detail: null,
    };
    const group = { id: 2, status: 'open', incidentCount: 1, firstSeenAt: AT, lastSeenAt: AT, latest: incident };
    let canLoadCases = false;
    const { user, address } = openPage('/incidents?reference=AB12CD', {
      'GET incidents': () => ({ body: pageOf(group) }),
      'GET incidents/2/cases': () =>
        canLoadCases ? { body: pageOf(incident) } : { status: 503, body: { error: 'down', code: 'unavailable' } },
    });
    await screen.findByRole('button', { name: 'Lỗi giỏ hàng' });
    await user.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    await waitFor(() => {
      expect(address()).not.toContain('reference=');
    });
    await user.click(screen.getByRole('button', { name: 'Lỗi giỏ hàng' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByRole('alert')).toBeInTheDocument();
    canLoadCases = true;
    await user.click(dialog.getByRole('button', { name: 'Thử lại' }));
    expect(await dialog.findByText(/AB12CD/)).toBeInTheDocument();
  });
});
