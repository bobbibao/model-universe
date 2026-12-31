import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UserProfilePage from '@/app/[locale]/user-profile/page';
import { NoticeList } from '@/features/notices/components/notice-list';
import { NoticePreferences } from '@/features/notices/components/notice-preferences';
import { type Notice, pathOf } from '@/features/notices/utils/notice';
import { SessionProvider } from '@/features/session/components/session-provider';
import { PageTexts } from '@/i18n/page-texts';
import { EventSourceStub } from './event-source-stub';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`307 ${path}`);
  },
}));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/account/notifications',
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

const SENT_AT = '2026-12-24T03:00:00.000Z';
const LIST = 'GET /api/v1/notifications';
const noticeOf = (values: Partial<Notice>): Notice => ({
  ...{ id: 1, kind: 'order_confirmed', entityId: 40, details: {}, readAt: null, createdAt: SENT_AT },
  ...values,
});
const pageOf = (items: readonly Notice[], total = items.length) => ({
  body: { items, page: 1, perPage: 30, total, unreadCount: items.filter(({ readAt }) => readAt === null).length },
});
const readAnswer = (notice: Notice) => ({ body: { ...notice, readAt: SENT_AT } });

const open = (answers: Parameters<typeof fakeVisitorApi>[0], embedded = false) => {
  const api = fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: ACCOUNT } }, ...answers });
  renderPage(
    <PageTexts
      locale="vi"
      namespaces={[
        ...(['account', 'cancellation', 'common', 'customerTools', 'notices'] as const),
        ...(['refundRequest', 'refusals', 'supportResolution'] as const),
      ]}
    >
      <SessionProvider>
        <NoticeList embedded={embedded} />
      </SessionProvider>
    </PageTexts>,
  );
  return api;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the notices of a customer', () => {
  it('says what changed, with its codes, amounts and the words of the shop', async () => {
    open({
      [LIST]: pageOf([
        noticeOf({
          kind: 'refund_update',
          details: { status: 'rejected', payoutFailed: true, amountVnd: 350_000, orderCode: 'DH40' },
        }),
        noticeOf({
          id: 2,
          kind: 'order_cancelled',
          details: { orderCode: 'DH41', reason: 'wrong_item' },
        }),
        noticeOf({
          id: 3,
          kind: 'partner_listing_update',
          details: { action: 'reject', listingId: 9, reason: 'Chụp mặt sau.' },
        }),
        noticeOf({ id: 5, kind: 'order_support_offered', details: { orderCode: 'DH42', outcome: 'repair' } }),
        noticeOf({ id: 4, kind: 'a_kind_of_tomorrow', details: { description: 'Shop mở cửa ngày lễ.' } }),
      ]),
    });

    const [refund, order, listing, support, unknown] = await screen.findAllByRole('heading', { level: 2 });
    const cardOf = (heading: HTMLElement | undefined) => {
      const card = heading?.closest('article');
      if (!card) throw new Error('A notice has a card.');
      return within(card);
    };
    cardOf(refund).getByText('Chuyển tiền chưa thành công · shop xử lý lại');
    cardOf(refund).getByText(/Số tiền: 350\.000/);
    cardOf(order).getByText('Lý do huỷ: Đặt nhầm sản phẩm hoặc số lượng');
    cardOf(listing).getByText('Shop cần bạn chỉnh sửa tin #9.');
    cardOf(listing).getByText('Chụp mặt sau.');
    cardOf(support).getByText('Sửa chữa');
    expect(unknown?.textContent).toBe('Cập nhật tài khoản');
    cardOf(unknown).getByText('Shop mở cửa ngày lễ.');
    expect(cardOf(unknown).queryByRole('link')).toBeNull();
  });

  it('marks one notice as read, and then everything', async () => {
    const [first, second] = [noticeOf({}), noticeOf({ id: 2, kind: 'order_delivered' })];
    let isAllRead = false;
    const api = open({
      [LIST]: () => {
        const at = isAllRead ? SENT_AT : null;
        return pageOf([first, second].map((notice) => ({ ...notice, readAt: at })));
      },
      'PUT /api/v1/notifications/1/read': readAnswer(first),
      'PUT /api/v1/notifications/read': () => {
        isAllRead = true;
        return {};
      },
    });

    expect(await screen.findByText('2 chưa đọc')).toBeInTheDocument();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Đánh dấu đã đọc' }))[0]!);
    expect(await screen.findByText('1 chưa đọc')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Đánh dấu đã đọc' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    await waitFor(() => {
      expect(screen.queryByText(/^\d+ chưa đọc$/)).toBeNull();
    });
    expect(screen.queryByRole('button', { name: /^Đánh dấu/ })).toBeNull();
    expect(api.callsOf('PUT /api/v1/notifications/read')).toHaveLength(1);
  });

  it('shows only what is not read yet', async () => {
    const answers = [noticeOf({}), noticeOf({ id: 2, kind: 'order_delivered', readAt: SENT_AT })];
    const asked: string[] = [];
    open({ [LIST]: pageOf(answers) });
    const send = globalThis.fetch;
    vi.stubGlobal('fetch', (request: Request) => {
      asked.push(new URL(request.url).search);
      return send(request);
    });
    const tab = await screen.findByRole('tab', { name: /^Chưa đọc/ });
    fireEvent.click(tab);
    await waitFor(() => {
      expect(asked).toContain('?page=1&perPage=30&isRead=false');
    });
  });

  it('says so when there is nothing', async () => {
    open({ [LIST]: pageOf([]) });
    await screen.findByText('Chưa có thông báo.');
  });

  it('matches each notice card heading level to its page heading level', async () => {
    open({ [LIST]: pageOf([noticeOf({ kind: 'order_confirmed' })]) }, true);
    expect(await screen.findByRole('heading', { level: 2, name: 'Thông báo của bạn' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 3, name: 'Đặt hàng thành công' })).toBeInTheDocument();
  });

  it('shows why the list did not come', async () => {
    open({ [LIST]: refusal(429, 'TOO_MANY_REQUESTS') });
    expect((await screen.findByRole('alert')).textContent).toContain('Bạn thao tác quá nhiều lần.');
  });

  it('clears notices and reloads for the replacement account on tab return', async () => {
    let currentUser = ACCOUNT;
    open({
      'GET /api/v1/auth/me': () => ({ body: { user: currentUser } }),
      [LIST]: () =>
        currentUser.id === ACCOUNT.id
          ? pageOf([noticeOf({ id: 1, kind: 'order_confirmed', details: { orderCode: 'DH40' } })])
          : { status: 500, body: { error: 'fail' } },
    });
    expect(await screen.findByText('Đặt hàng thành công')).toBeInTheDocument();

    currentUser = { ...ACCOUNT, id: 99, firstName: 'Bình', email: 'b@shop.example' };
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Đặt hàng thành công')).toBeNull();
  });

  it('keeps the inbox frame and aside mounted while session is loading', async () => {
    let resolveMe!: (response: Response) => void;
    const mePending = new Promise<Response>((resolve) => {
      resolveMe = resolve;
    });
    vi.stubGlobal('fetch', (target: Request | string): Promise<Response> => {
      const { pathname } = new URL(typeof target === 'string' ? target : target.url);
      if (pathname === '/api/v1/auth/me') return mePending;
      return Promise.resolve(Response.json(pageOf([noticeOf({ kind: 'order_confirmed' })]).body));
    });

    renderPage(
      <PageTexts
        locale="vi"
        namespaces={[
          ...(['account', 'cancellation', 'common', 'customerTools', 'notices'] as const),
          ...(['refundRequest', 'refusals', 'supportResolution'] as const),
        ]}
      >
        <SessionProvider>
          <NoticeList aside={<aside>Tiện ích bên phải</aside>} />
        </SessionProvider>
      </PageTexts>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Thông báo của bạn' })).toBeInTheDocument();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    const sidebar = screen.getByRole('complementary');
    expect(sidebar).toHaveTextContent('Tiện ích bên phải');

    await act(async () => {
      resolveMe(Response.json({ user: ACCOUNT }));
      await new Promise((done) => {
        setTimeout(done, 0);
      });
    });

    expect(await screen.findByText('Đặt hàng thành công')).toBeInTheDocument();
    expect(screen.getByRole('complementary')).toBe(sidebar);
  });
});

describe('what a notice opens', () => {
  it.each([
    [{ kind: 'order_shipped' }, '/order-history?order=40'],
    [{ kind: 'reservation_deadline' }, '/reservations?hold=40'],
    [{ kind: 'buyback_final_quote' }, '/services/sell?yeucau=40'],
    [{ kind: 'pawn_due' }, '/services/pawn?yeucau=40'],
    [{ kind: 'restock' }, '/shop/product/40'],
    [{ kind: 'loyalty_earned' }, null],
    [{ kind: 'voucher_expiring' }, '/cart'],
    [{ kind: 'partner_update' }, '/services/partner'],
    [{ kind: 'partner_listing_update', details: { listingId: 9 } }, '/partner/inventory?tin=9'],
    [{ kind: 'refund_update', details: { purpose: 'purchase_refund', targetId: 5 } }, '/order-history?order=5'],
    [{ kind: 'refund_update', details: { purpose: 'hold_refund', targetId: 6 } }, '/reservations?hold=6'],
    [{ kind: 'refund_update', details: { purpose: 'pawn_payout', targetId: 7 } }, '/services/pawn?yeucau=7'],
    [{ kind: 'refund_update' }, null],
    [{ kind: 'something_else' }, null],
  ] as const)('%o', (values, path) => {
    expect(pathOf(noticeOf(values))).toBe(path);
  });
});

describe('the links of the emails', () => {
  it.each(['orders', 'inbox', 'loyalty', 'addresses'])('section=%s opens inside the account hub', async (section) => {
    const page = await UserProfilePage({
      params: Promise.resolve({ locale: 'vi' }),
      searchParams: Promise.resolve({ section }),
    });
    expect(page).toBeTruthy();
  });
});

describe('a page of notices that stays open', () => {
  it('shows a new notice and the new number without being asked', async () => {
    let items = [noticeOf({ id: 1, readAt: SENT_AT })];
    const { callsOf } = open({ [LIST]: () => pageOf(items) });
    await screen.findByText('Đặt hàng thành công');
    // The list and the session load side by side; the stream opens with the session.
    await waitFor(() => {
      expect(EventSourceStub.open.size).toBe(1);
    });
    act(() => {
      EventSourceStub.send({ latestId: 1, unreadCount: 0, notices: [] });
    });
    const asked = () => callsOf(LIST).length;
    expect(asked()).toBe(1);

    const news = noticeOf({ id: 2, kind: 'refund_update' });
    items = [news, ...items];
    act(() => {
      EventSourceStub.send({ latestId: 2, unreadCount: 1, notices: [news] });
    });
    expect(await screen.findByText('Cập nhật hoàn tiền')).toBeInTheDocument();
    expect(screen.getByText('1 chưa đọc')).toBeInTheDocument();
    expect([...EventSourceStub.open].map(({ url }) => url)).toEqual(['/api/v1/notifications/stream']);
  });
});

describe('how a customer hears from the shop', () => {
  const PREFERENCES = 'GET /api/v1/notifications/preferences';
  const SAVE = 'PUT /api/v1/notifications/preferences';
  const SUBSCRIPTION = '/api/v1/notifications/push-subscription';
  const ON = { hasEmail: true, hasInbox: true, hasPush: true };
  const topics = [
    { topic: 'service', isRequired: true, ...ON },
    { topic: 'voucher', isRequired: false, ...ON },
  ];
  const openPreferences = (answers: Parameters<typeof fakeVisitorApi>[0], pushKey: string | null = null) => {
    const api = fakeVisitorApi({
      'GET /api/v1/auth/me': { body: { user: ACCOUNT } },
      [PREFERENCES]: { body: { topics, pushKey } },
      ...answers,
    });
    renderPage(
      <PageTexts locale="vi" namespaces={['account', 'notices', 'refusals']}>
        <SessionProvider>
          <NoticePreferences />
        </SessionProvider>
      </PageTexts>,
    );
    return api;
  };

  it('can be changed for vouchers, not for money and contracts', async () => {
    const changed = { topic: 'voucher', isRequired: false, ...ON, hasEmail: false };
    const { callsOf } = openPreferences({ [SAVE]: { body: { topics: [topics[0], changed], pushKey: null } } });
    const service = within(await screen.findByRole('group', { name: 'Đơn hàng, thanh toán và hợp đồng' }));
    for (const box of service.getAllByRole('checkbox')) expect(box).toBeDisabled();
    const voucher = within(screen.getByRole('group', { name: 'Voucher sắp hết hạn' }));
    expect(voucher.queryByRole('checkbox', { name: 'Trình duyệt' })).not.toBeInTheDocument();
    fireEvent.click(voucher.getByRole('checkbox', { name: 'Email' }));
    await waitFor(() => {
      expect(voucher.getByRole('checkbox', { name: 'Email' })).not.toBeChecked();
    });
    expect(callsOf(SAVE)).toEqual([{ topics: [{ topic: 'voucher', ...ON, hasEmail: false }] }]);
  });

  it('says when a browser cannot show notices', async () => {
    openPreferences({}, 'the-key');
    expect(await screen.findByText(/Trình duyệt này không hiện được thông báo/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bật trên trình duyệt/ })).not.toBeInTheDocument();
  });

  it('subscribes this browser after a click, and lets it go again', async () => {
    const endpoint = 'https://fcm.googleapis.com/fcm/send/a';
    const keys = { p256dh: 'public', auth: 'secret' };
    let current: object | null = null;
    const unsubscribe = vi.fn(() => {
      current = null;
      return Promise.resolve(true);
    });
    const subscribe = vi.fn(() => {
      current = { endpoint, unsubscribe, toJSON: () => ({ endpoint, keys }) };
      return Promise.resolve(current);
    });
    const worker = { pushManager: { getSubscription: () => Promise.resolve(current), subscribe } };
    const register = vi.fn(() => Promise.resolve(worker));
    vi.stubGlobal('PushManager', vi.fn());
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: () => Promise.resolve('granted') });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register, ready: Promise.resolve(worker), getRegistration: () => Promise.resolve(worker) },
    });
    const { callsOf } = openPreferences(
      { [`PUT ${SUBSCRIPTION}`]: { status: 204 }, [`DELETE ${SUBSCRIPTION}`]: { status: 204 } },
      'the-key',
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Bật trên trình duyệt này' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tắt trên trình duyệt này' }));
    expect(await screen.findByRole('button', { name: 'Bật trên trình duyệt này' })).toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'serviceWorker');

    expect(register).toHaveBeenCalledWith('/sw.js');
    expect(subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: 'the-key' });
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(callsOf(`PUT ${SUBSCRIPTION}`)).toEqual([{ endpoint, keys }]);
    expect(callsOf(`DELETE ${SUBSCRIPTION}`)).toEqual([{ endpoint }]);
  });

  it('reloads notification preferences when another account signs in', async () => {
    let currentUser = ACCOUNT;
    const otherTopics = [
      { topic: 'service', isRequired: true, ...ON },
      { topic: 'voucher', isRequired: false, ...ON, hasEmail: false },
    ];
    openPreferences({
      'GET /api/v1/auth/me': () => ({ body: { user: currentUser } }),
      [PREFERENCES]: () => ({ body: { topics: currentUser.id === ACCOUNT.id ? topics : otherTopics, pushKey: null } }),
    });
    const voucher = within(await screen.findByRole('group', { name: 'Voucher sắp hết hạn' }));
    expect(voucher.getByRole('checkbox', { name: 'Email' })).toBeChecked();

    currentUser = { ...ACCOUNT, id: 99, firstName: 'Bình', email: 'b@shop.example' };
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => {
      const nextVoucher = within(screen.getByRole('group', { name: 'Voucher sắp hết hạn' }));
      expect(nextVoucher.getByRole('checkbox', { name: 'Email' })).not.toBeChecked();
    });
  });
});
