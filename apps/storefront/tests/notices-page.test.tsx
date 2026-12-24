import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UserProfilePage from '@/app/[locale]/user-profile/page';
import { AccountNavIsland } from '@/features/account/islands/account-nav.island';
import { NoticeListIsland } from '@/features/notices/islands/notice-list.island';
import { UnreadNoticesProvider } from '@/features/notices/islands/unread-notices.island';
import { type Notice, pathOf } from '@/features/notices/notice';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { PageTexts } from '@/i18n/page-texts';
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
  body: { items, page: 1, perPage: 20, total, unreadCount: items.filter(({ readAt }) => readAt === null).length },
});
const readAnswer = (notice: Notice) => ({ body: { ...notice, readAt: SENT_AT } });

const open = (answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const api = fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: ACCOUNT } }, ...answers });
  renderPage(
    <PageTexts locale="vi" namespaces={['account', 'notices', 'refusals']}>
      <SessionProvider>
        <UnreadNoticesProvider>
          <AccountNavIsland hasAssistant={false} />
          <NoticeListIsland />
        </UnreadNoticesProvider>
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
          details: { orderCode: 'DH41', refundVnd: 0, reason: 'wrong_item' },
        }),
        noticeOf({
          id: 3,
          kind: 'partner_listing_update',
          details: { action: 'reject', listingId: 9, reason: 'Chụp mặt sau.' },
        }),
        noticeOf({ id: 5, kind: 'order_support_offered', details: { orderCode: 'DH42', outcome: 'repair' } }),
        noticeOf({ id: 4, kind: 'a_kind_of_tomorrow', details: { note: 'Shop mở cửa ngày lễ.' } }),
      ]),
    });

    const [refund, order, listing, support, unknown] = await screen.findAllByRole('heading', { level: 3 });
    const cardOf = (heading: HTMLElement | undefined) => within(heading?.closest('li') as HTMLElement);
    cardOf(refund).getByText('Chuyển tiền chưa thành công · shop xử lý lại');
    cardOf(refund).getByText(/Số tiền: 350\.000/);
    cardOf(order).getByText('Đặt nhầm sản phẩm hoặc số lượng');
    expect(cardOf(order).queryByText(/Hoàn lại/)).toBeNull();
    cardOf(listing).getByText('Shop cần bạn chỉnh sửa tin #9.');
    cardOf(listing).getByText('Chụp mặt sau.');
    cardOf(support).getByText('Sửa chữa');
    expect(unknown?.textContent).toContain('Thông báo từ shop');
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

    expect(await screen.findByRole('link', { name: 'Thông báo (2 chưa đọc)' })).toBeInTheDocument();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Đánh dấu đã đọc' }))[0]!);
    expect(await screen.findByRole('link', { name: 'Thông báo (1 chưa đọc)' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Đánh dấu đã đọc' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    expect(await screen.findByRole('link', { name: 'Thông báo' })).toBeInTheDocument();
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
    fireEvent.mouseDown(tab);
    fireEvent.focus(tab);
    await waitFor(() => {
      expect(asked).toContain('?page=1&perPage=20&isRead=false');
    });
  });

  it('says so when there is nothing', async () => {
    open({ [LIST]: pageOf([]) });
    await screen.findByText('Chưa có thông báo');
  });

  it('shows why the list did not come', async () => {
    open({ [LIST]: refusal(429, 'TOO_MANY_REQUESTS') });
    expect((await screen.findByRole('alert')).textContent).toContain('Có quá nhiều yêu cầu cùng lúc.');
  });
});

describe('what a notice opens', () => {
  it.each([
    [{ kind: 'order_shipped' }, '/order-history?order=40'],
    [{ kind: 'reservation_deadline' }, '/reservations?hold=40'],
    [{ kind: 'buyback_final_quote' }, '/services/sell?yeucau=40'],
    [{ kind: 'pawn_due' }, '/services/pawn?yeucau=40'],
    [{ kind: 'restock' }, '/shop/product/40'],
    [{ kind: 'loyalty_earned' }, '/services/loyalty'],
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
  it.each([
    ['orders', '/vi/order-history'],
    ['inbox', '/vi/account/notifications'],
    ['loyalty', '/vi/services/loyalty'],
    ['addresses', '/vi/account/addresses'],
  ])('section=%s', async (section, path) => {
    const page = UserProfilePage({
      params: Promise.resolve({ locale: 'vi' }),
      searchParams: Promise.resolve({ section }),
    });
    await expect(page).rejects.toThrow(`307 ${path}`);
  });
});
