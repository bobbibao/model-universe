import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import { MembershipPage } from '@/features/loyalty/pages/membership-page';
import { type Membership, type WalletItem, walletStateOf } from '@/features/loyalty/utils/membership';
import { SessionProvider } from '@/features/session/components/session-provider';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/services/loyalty',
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

const NOW = '2026-12-24T03:00:00.000Z';
const entryOf = (
  id: number,
  kind: Membership['history'][number]['kind'],
  balanceDelta: number,
  details: Record<string, unknown> = {},
  reason = '',
): Membership['history'][number] => ({
  ...{ id, kind, balanceDelta, details, reason, userId: 7, policyVersion: 1, usedDelta: 0, createdAt: NOW },
  ...{ sourceReference: `made-up:${String(id)}`, lifetimeDelta: kind === 'earn' ? balanceDelta : 0 },
});
const itemOf = (values: Partial<WalletItem> = {}): WalletItem => ({
  ...{ id: 1, userId: 7, rewardKey: 'fixed-60', requestKey: 'k', pointsCost: 60, status: 'issued' },
  ...{ couponId: 5, giftProductId: null, rewardSnapshot: {}, shipping: null },
  ...{ fulfilledAt: null, fulfillmentReference: null, createdAt: NOW },
  coupon: {
    ...{
      id: 5,
      code: 'MU-THU',
      discountPercent: 0,
      fixedAmountVnd: 50_000,
      maxDiscountVnd: 50_000,
      maxShippingVnd: null,
    },
    ...{ minOrderVnd: 500_000, expirationDate: '2099-01-23T00:00:00.000Z', reservedOrderId: null, usedAt: null },
  },
  ...values,
});
const GIFT = itemOf({
  ...{ id: 2, rewardKey: 'gift-3', coupon: null, couponId: null, giftProductId: 3, pointsCost: 40 },
  rewardSnapshot: { titleVi: 'Base trưng bày', titleEn: 'Display base' },
});
const membershipOf = (values: Partial<Membership> = {}): Membership => ({
  ...{ active: true, policyVersion: 1, tiers: [], claims: [], wallet: [], history: [], pending: [] },
  balances: {
    ...{ available: 80, lifetime: 80, used: 0, debt: 0, tier: { name: 'MEMBER', points: 0 } },
    nextTier: { name: 'BRONZE', points: 150 },
  },
  rewards: [
    { key: 'fixed-60', kind: 'fixed', points: 60, amount: 50_000, minOrderVnd: 500_000, maxDiscountVnd: 50_000 },
    { key: 'fixed-110', kind: 'fixed', points: 110, amount: 100_000, minOrderVnd: 1_000_000, maxDiscountVnd: 100_000 },
  ],
  gifts: [],
  ...values,
});

const MEMBERSHIP = 'GET /api/v1/loyalty';
const REDEEM = 'POST /api/v1/loyalty/redeem';

const open = (answers: Parameters<typeof fakeVisitorApi>[0], embedded = true) => {
  const api = fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: ACCOUNT } }, ...answers });
  renderPage(
    <SessionProvider>
      <PageTexts
        locale="vi"
        namespaces={[
          ...([
            'account',
            'address',
            'calendar',
            'checkout',
            'common',
            'customerTools',
            'experience',
            'loyalty',
            'member',
          ] as const),
          ...(['refusals', 'requests', 'tiers'] as const),
        ]}
      >
        <MembershipPage embedded={embedded} />
      </PageTexts>
      <ToastHost closeLabel="Đóng" />
    </SessionProvider>,
  );
  return api;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the points of a member', () => {
  it('leads a member from the page of the club to the account', async () => {
    const { callsOf } = open({ [MEMBERSHIP]: { body: membershipOf() } }, false);
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/user-profile?section=membership');
    });
    expect(callsOf(MEMBERSHIP)).toHaveLength(0);
  });

  it('redeems a voucher once, also when the first answer got lost', async () => {
    const answers = [refusal(503, 'UNAVAILABLE'), { body: itemOf() }];
    const { callsOf } = open({
      [MEMBERSHIP]: () => ({ body: membershipOf(answers.length > 0 ? {} : { wallet: [itemOf()] }) }),
      [REDEEM]: () => answers.shift() ?? {},
    });
    expect(await screen.findByText(/Cần thêm 30 điểm/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Đổi thưởng' })[1]).toBeDisabled();

    fireEvent.click(screen.getAllByRole('button', { name: 'Đổi thưởng' })[0]!);
    await waitFor(() => {
      expect(callsOf(REDEEM)).toHaveLength(1);
    });
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Đổi thưởng' })[0]).toBeEnabled();
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Đổi thưởng' })[0]!);

    expect(await screen.findByText('MU-THU')).toBeInTheDocument();
    const [first, second] = callsOf(REDEEM);
    expect(first).toEqual({ rewardKey: 'fixed-60', requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(second).toEqual(first);
  });

  it('offers free shipping for points, and names it in the wallet', async () => {
    const reward = { key: 'freeship-30000', kind: 'freeship', points: 35, amount: 30_000, maxDiscountVnd: 0 } as const;
    const coupon = {
      ...{
        id: 6,
        code: 'MU-SHIP',
        discountPercent: 0,
        fixedAmountVnd: 0,
        maxDiscountVnd: null,
        maxShippingVnd: 30_000,
      },
      ...{ minOrderVnd: 500_000, expirationDate: '2099-01-23T00:00:00.000Z', reservedOrderId: null, usedAt: null },
    };
    const { callsOf } = open({
      [MEMBERSHIP]: {
        body: membershipOf({
          rewards: [...membershipOf().rewards, { ...reward, minOrderVnd: 500_000 }],
          wallet: [itemOf({ rewardKey: reward.key, coupon })],
        }),
      },
      [REDEEM]: { body: itemOf() },
    });
    expect(await screen.findByText(/^Giảm phí vận chuyển tới 30\.000/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Freeship' }));
    expect(screen.getByRole('heading', { name: /^Freeship 30\.000/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đổi thưởng' }));
    await waitFor(() => {
      expect(callsOf(REDEEM)).toEqual([expect.objectContaining({ rewardKey: 'freeship-30000' })]);
    });
  });

  it('has no place for free shipping while the shop gives none for points', async () => {
    open({ [MEMBERSHIP]: { body: membershipOf() } });
    expect(await screen.findByRole('tab', { name: 'Giảm tiền' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Freeship' })).not.toBeInTheDocument();
  });

  it('words each line of the history', async () => {
    open({
      [MEMBERSHIP]: {
        body: membershipOf({
          history: [
            entryOf(9, 'redeem', -60, { rewardKey: 'fixed-60' }),
            entryOf(10, 'redeem', -35, { rewardKey: 'freeship-30000' }),
            entryOf(8, 'wheel', 5, {}, 'Vòng quay: 5 điểm'),
            entryOf(4, 'wheel', 0, {}, 'Vòng quay: Chúc may mắn'),
            entryOf(7, 'reverse', -1, { orderId: 21, eligibleVnd: 700_000 }),
            entryOf(6, 'earn', 18, { orderId: 21, eligibleVnd: 756_500 }),
            entryOf(5, 'earn', 3, { action: 'review_reward' }),
          ],
          pending: [
            { orderId: 22, points: 4, status: 'RETURN_CONTROL', paymentStatus: 'PAID', creditsAt: NOW, createdAt: NOW },
          ],
        }),
      },
    });
    expect(await screen.findByText(/Voucher giảm 50\.000/)).toBeInTheDocument();
    expect(screen.getByText(/^Freeship 30\.000/)).toBeInTheDocument();
    expect(screen.getByText('Trúng 5 điểm')).toBeInTheDocument();
    expect(screen.getByText('Chúc may mắn')).toBeInTheDocument();
    expect(screen.getByText('Tính lại điểm: đơn #21')).toBeInTheDocument();
    expect(screen.getByText(/756\.500/)).toBeInTheDocument();
    expect(screen.getByText('Thưởng đánh giá sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Cộng điểm ngày 24/12/2026')).toBeInTheDocument();
  });

  it('sends a gift where the member asks, starting from the name and phone of the account', async () => {
    const delivery = 'POST /api/v1/loyalty/gifts/2/delivery';
    const { callsOf } = open({
      [MEMBERSHIP]: { body: membershipOf({ wallet: [GIFT] }) },
      [delivery]: { body: { ...GIFT, status: 'requested' } },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Đăng ký giao quà' }));
    expect(screen.getByLabelText('Họ tên người nhận')).toHaveValue(`${ACCOUNT.lastName} ${ACCOUNT.firstName}`);
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0900000001' } });
    fireEvent.change(screen.getByLabelText('Địa chỉ'), { target: { value: '1 Đường Thử, Phường Bến Nghé' } });
    fireEvent.change(screen.getByLabelText('Tỉnh / thành phố'), { target: { value: 'Thành phố Hồ Chí Minh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    await waitFor(() => {
      expect(callsOf(delivery)).toEqual([
        {
          shipping: {
            ...{ recipientName: `${ACCOUNT.lastName} ${ACCOUNT.firstName}`, phone: '0900000001' },
            ...{ address: '1 Đường Thử, Phường Bến Nghé', city: 'Thành phố Hồ Chí Minh' },
          },
        },
      ]);
    });
    await waitFor(() => {
      expect(screen.queryByLabelText('Địa chỉ')).toBeNull();
    });
  });

  it('knows whether a voucher can still be used', () => {
    const now = Date.parse(NOW);
    const coupon = itemOf().coupon!;
    expect(walletStateOf(itemOf(), now)).toBe('issued');
    expect(walletStateOf(itemOf({ coupon: { ...coupon, expirationDate: NOW } }), now)).toBe('expired');
    expect(walletStateOf(itemOf({ coupon: { ...coupon, reservedOrderId: 4 } }), now)).toBe('reserved');
    expect(walletStateOf(itemOf({ coupon: { ...coupon, reservedOrderId: 4, usedAt: NOW } }), now)).toBe('used');
    expect(walletStateOf({ ...GIFT, status: 'fulfilled' }, now)).toBe('fulfilled');
  });

  it('clears loaded points and vouchers when another account signs in', async () => {
    let currentUser = ACCOUNT;
    open({
      'GET /api/v1/auth/me': () => ({ body: { user: currentUser } }),
      [MEMBERSHIP]: () =>
        currentUser.id === ACCOUNT.id
          ? { body: membershipOf({ wallet: [itemOf()] }) }
          : { status: 500, body: { error: 'fail' } },
    });
    expect(await screen.findByText('MU-THU')).toBeInTheDocument();

    currentUser = { ...ACCOUNT, id: 99, firstName: 'Bình', email: 'b@shop.example' };
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('MU-THU')).toBeNull();
  });
});

it('estimates points before verification and submits private video proof without an invoice number', async () => {
  const route = 'POST /api/v1/loyalty/claims';
  const { callsOf } = open({
    [MEMBERSHIP]: { body: membershipOf() },
    [route]: { body: { id: 8 } },
    'POST /api/v1/uploads': { body: { uploadId: 'sample', url: '/proof', headers: {} } },
    'PUT /proof': {},
    'POST /api/v1/uploads/sample/complete': { body: { id: 17 } },
  });
  fireEvent.click(await screen.findByText('Tích điểm đơn hàng cũ'));
  fireEvent.change(screen.getByLabelText('Tên sản phẩm'), { target: { value: 'Sample kit' } });
  fireEvent.change(screen.getByLabelText(/Tiền hàng đã trả/), { target: { value: '2000000' } });
  expect(screen.getByText('Dự kiến 50 điểm')).toBeInTheDocument();
  const submit = screen.getByRole('button', { name: 'Gửi yêu cầu tích điểm' });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/Ngày mua/), { target: { value: '2024-04-01' } });
  fireEvent.change(screen.getByLabelText(/Bằng chứng riêng tư/), {
    target: { files: [new File(['sample'], 'proof.mp4', { type: 'video/mp4' })] },
  });
  await screen.findByText('proof.mp4');
  fireEvent.click(submit);
  await waitFor(() => {
    expect(callsOf(route)).toEqual([
      expect.objectContaining({ claimedVnd: 2000000, productName: 'Sample kit', orderCode: null, evidenceIds: [17] }),
    ]);
  });
});
