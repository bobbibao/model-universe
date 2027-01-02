import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

  it('pops up new orders for staff, who have no page of alerts to open', async () => {
    const order = {
      id: 6,
      kind: 'order_placed',
      orderId: 12,
      title: 'Đơn mới #12',
      summary: '2 mô hình',
      createdAt: AT,
    };
    openPage('/orders', { 'GET orders': () => ({ body: NOTHING }) }, 'STAFF');
    await waitFor(() => {
      expect([...EventSourceStub.open].map(({ url }) => url)).toEqual(['/api/v1/admin/notifications/alerts/stream']);
    });
    act(() => {
      EventSourceStub.send({ latestId: 6, alerts: [order], openCount: 3 });
    });
    expect(await screen.findByText('Đơn mới #12')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /cảnh báo chưa xử lý/ })).not.toBeInTheDocument();
  });

  it('counts the open alerts on the bell of an admin, and forgets those that were settled', async () => {
    openPage('/audit', {});
    expect(await screen.findByRole('button', { name: 'Cảnh báo' })).toHaveAttribute('aria-expanded', 'false');
    // The bell stands before its stream is open.
    await waitFor(() => {
      expect(EventSourceStub.open.size).toBe(1);
    });
    act(() => {
      EventSourceStub.send({ latestId: 5, alerts: [], openCount: 2 });
    });
    expect(await screen.findByRole('button', { name: '2 cảnh báo chưa xử lý' })).toBeInTheDocument();
    act(() => {
      EventSourceStub.send({ latestId: 5, alerts: [], openCount: 0 });
    });
    expect(screen.queryByRole('button', { name: /chưa xử lý/ })).not.toBeInTheDocument();
  });

  it('opens the alerts behind the bell: what is new here, the way to each, and settled with one click', async () => {
    window.localStorage.clear();
    const alertOf = (id: number, orderId: number | null) => ({
      id,
      kind: 'order_placed',
      orderId,
      productId: null,
      title: `Đơn mới #${id}`,
      content: '2 mô hình',
      status: 'open',
      resolvedByUserId: null,
      page: orderId === null ? 'alerts' : `orders/${orderId}`,
      topic: 'orders',
      createdAt: AT,
      deliveries: [],
    });
    const { calls } = openPage('/audit', {
      'GET notifications/alerts': () => ({
        body: { ...pageOf(alertOf(8, 12)), items: [alertOf(8, 12), alertOf(7, null)] },
      }),
      'PUT notifications/alerts/8/resolution': () => ({ status: 204 }),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Cảnh báo' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Thông báo' }));
    expect(await panel.findByRole('link', { name: /Đơn mới #8/ })).toHaveAttribute('href', '/orders/12');
    expect(panel.getByRole('link', { name: /Đơn mới #7/ })).toHaveAttribute('href', '/alerts');
    expect(panel.getAllByText('Mới')).toHaveLength(2);
    await user.click(panel.getByRole('button', { name: 'Đánh dấu đã đọc' }));
    expect(panel.queryByText('Mới')).not.toBeInTheDocument();
    expect(panel.getByRole('link', { name: /Đơn mới #8/ })).toBeInTheDocument();

    await user.click(panel.getByRole('button', { name: 'Đánh dấu đã xử lý: Đơn mới #8' }));
    await waitFor(() => {
      expect(panel.queryByRole('link', { name: /Đơn mới #8/ })).not.toBeInTheDocument();
    });
    expect(panel.getByRole('link', { name: /Đơn mới #7/ })).toBeInTheDocument();
    expect(panel.getByRole('link', { name: 'Xem tất cả cảnh báo' })).toHaveAttribute('href', '/alerts');
    expect(calls.filter(({ call }) => call.startsWith('PUT'))).toHaveLength(1);
    window.localStorage.clear();
  });

  it('keeps the card of a new order away from whoever turned it off', async () => {
    window.localStorage.setItem('admin-appearance', JSON.stringify({ hasAlertCards: false, hasOrderSound: false }));
    openPage('/audit', {});
    await screen.findByRole('button', { name: 'Cảnh báo' });
    await waitFor(() => {
      expect(EventSourceStub.open.size).toBe(1);
    });
    const order = {
      id: 6,
      kind: 'order_placed',
      orderId: 12,
      title: 'Đơn mới #12',
      summary: '2 mô hình',
      createdAt: AT,
    };
    act(() => {
      EventSourceStub.send({ latestId: 6, alerts: [order], openCount: 1 });
    });
    expect(await screen.findByRole('button', { name: '1 cảnh báo chưa xử lý' })).toBeInTheDocument();
    expect(screen.queryByText('Đơn mới #12')).not.toBeInTheDocument();
    window.localStorage.clear();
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
