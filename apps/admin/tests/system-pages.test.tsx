import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POLICIES, readTerms, textsOf } from '../src/features/policies/policy';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T02:00:00.000Z';
const NOTHING = { items: [], page: 1, perPage: 20, total: 0 };
const pageOf = (...items: readonly unknown[]) => ({ ...NOTHING, items, total: items.length });

const openPage = (path: string, answers: Answers, role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn(role) }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    'GET notifications/alerts/live': () => ({ body: { latestId: 0, alerts: [] } }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  return { calls, sent, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('policies', () => {
  const LOYALTY = {
    id: 5,
    name: 'loyalty',
    version: 2,
    settings: {
      rewardTable: 'source_shared_v1',
      stacking: 'v6.2',
      refundRounding: 'cumulative_net',
      lifetimeRefund: 'reverse_earned',
      voucherExpiryDays: 30,
      returnControlDays: 14,
    },
    reason: 'Quy tắc mới',
    approvedByUserId: 1,
    createdAt: AT,
  };

  it('approves the next version of what was read, only with a reason and a clear yes', async () => {
    const { sent, user } = openPage('/commerce/policies', {
      'GET policies': () => ({ body: pageOf(LOYALTY) }),
      'POST policies/loyalty/approval': () => refusal(409, 'POLICY_CHANGED'),
    });
    const days = await screen.findByLabelText(/^Hạn mã ưu đãi/);
    await user.clear(days);
    await user.type(days, '45');
    await user.click(screen.getByRole('button', { name: 'Duyệt phiên bản 3' }));
    expect(screen.getByText('Hãy ghi lý do.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Lý do phê duyệt/), 'Kéo dài hạn mã');
    await user.click(screen.getByRole('button', { name: 'Duyệt phiên bản 3' }));
    expect(sent('POST policies/loyalty/approval')).toEqual([]);
    await user.click(screen.getByRole('checkbox', { name: /Tôi phê duyệt/ }));
    await user.click(screen.getByRole('button', { name: 'Duyệt phiên bản 3' }));
    expect(await screen.findByText(/Người khác vừa duyệt phiên bản mới/)).toBeInTheDocument();
    expect(sent('POST policies/loyalty/approval')).toEqual([
      {
        expectedVersion: 2,
        settings: { ...LOYALTY.settings, voucherExpiryDays: 45 },
        reason: 'Kéo dài hạn mã',
        isConfirmed: true,
      },
    ]);
  });

  it('reads percent as basis points and keeps the guards of the owner', () => {
    const start = textsOf('voucher', POLICIES.voucher.startingValues ?? {});
    expect(readTerms('voucher', start)).toEqual({ settings: POLICIES.voucher.startingValues, errors: {} });
    expect(readTerms('voucher', { ...start, feeBps: '2,35' }).settings).toMatchObject({ feeBps: 235 });
    expect(readTerms('voucher', { ...start, keepPlainBps: '79,9' }).errors).toEqual({
      keepPlainBps: 'Cần một số từ 80% đến 100%.',
    });
    expect(readTerms('voucher', { ...start, minimumProfitVnd: '' }).errors).toHaveProperty('minimumProfitVnd');
    const pawn = textsOf('pawn', POLICIES.pawn.startingValues ?? {});
    expect(readTerms('pawn', { ...pawn, dailyRateBasisPoints: '0' }).settings).toMatchObject({
      dailyRateBasisPoints: 0,
      graceDays: 2,
    });
    expect(Object.keys(readTerms('marketplace', textsOf('marketplace', {})).errors)).toHaveLength(5);
  });
});

describe('alerts and messages', () => {
  const FAILED = { id: 8, channel: 'telegram', status: 'failed', attemptCount: 5, lastError: 'timeout', sentAt: null };

  it('shows what waits first; an alert is settled and a lost message sent again', async () => {
    let isOpen = true;
    const alert = {
      id: 4,
      kind: 'order_placed',
      orderId: 12,
      title: 'Đơn mới #12',
      content: 'Khách đặt hàng',
      status: 'open',
      resolvedByUserId: null,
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
    await user.click(screen.getByRole('button', { name: 'Gửi lại' }));
    expect(await screen.findByText('Tin sẽ được gửi lại trong giây lát.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đánh dấu đã xử lý' }));
    expect(await screen.findByText('Không có cảnh báo.')).toBeInTheDocument();
    expect(sent('PUT notifications/deliveries/8/retry')).toHaveLength(1);
    expect(sent('PUT notifications/alerts/4/resolution')).toHaveLength(1);
  });

  it('pops up new orders for staff, never those from before the page was opened', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const order = {
      id: 6,
      kind: 'order_placed',
      orderId: 12,
      title: 'Đơn mới #12',
      summary: '2 sản phẩm',
      createdAt: AT,
    };
    let isFirst = true;
    const { calls } = openPage(
      '/orders',
      {
        'GET orders': () => ({ body: NOTHING }),
        'GET notifications/alerts/live': () => {
          const body = isFirst ? { latestId: 5, alerts: [] } : { latestId: 6, alerts: [order] };
          isFirst = false;
          return { body };
        },
      },
      'STAFF',
    );
    const asked = () =>
      calls.filter(({ call }) => call === 'GET notifications/alerts/live').map(({ search }) => search);
    await waitFor(() => {
      expect(asked()).toEqual(['']);
    });
    await vi.advanceTimersByTimeAsync(15_100);
    expect(await screen.findByText('Đơn mới #12')).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(15_100);
    expect(asked()).toEqual(['', '?after=5', '?after=6']);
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
    await user.type(screen.getByLabelText('Thao tác'), 'refunds.');
    await user.click(screen.getByRole('button', { name: 'Lọc' }));
    await waitFor(() => {
      expect(calls.filter(({ call }) => call === 'GET audit/events').at(-1)?.search).toMatch(
        /action=refunds\.&outcome=denied/,
      );
    });
    await user.click(screen.getByRole('button', { name: 'Kiểm tra nhật ký có bị sửa' }));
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
    await user.click(screen.getByRole('button', { name: 'Không đọc được giỏ' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText(/AB12CD/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Đã xử lý' }));
    expect(await screen.findByText('Đã đổi trạng thái sự cố.')).toBeInTheDocument();
    expect(sent('PUT incidents/2/status')).toEqual([{ status: 'resolved' }]);
  });
});

it('shows money and stock that do not match, each with its record', async () => {
  openPage('/finance/differences', {
    'GET finance/differences': () => ({
      body: [
        { kind: 'order_deposit', recordId: 12, productId: null, expected: 200_000, actual: 150_000 },
        { kind: 'order_stock', recordId: 13, productId: 9, expected: 1, actual: 2 },
      ],
    }),
  });
  expect(await screen.findByRole('link', { name: 'Đơn #12' })).toHaveAttribute('href', '/orders/12');
  expect(screen.getByText(/^-50\.000/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sản phẩm #9' })).toHaveAttribute('href', '/products/9');
  expect(screen.getByText('+1 sản phẩm')).toBeInTheDocument();
});
