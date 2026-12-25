import { ToastProvider } from '@mu/ui';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MembershipIsland } from '@/features/loyalty/islands/membership.island';
import { type Membership, type WalletItem, walletStateOf } from '@/features/loyalty/membership';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

vi.mock('@/i18n/navigation', () => ({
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
    ...{ id: 5, code: 'MU-THU', discountPercent: 0, fixedAmountVnd: 50_000, maxDiscountVnd: 50_000 },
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

const open = (answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const api = fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: ACCOUNT } }, ...answers });
  renderPage(
    <ToastProvider>
      <SessionProvider>
        <PageTexts
          locale="vi"
          namespaces={[
            ...(['account', 'address', 'addresses', 'checkout', 'customerTools', 'loyalty'] as const),
            ...(['membership', 'refusals', 'requests', 'tiers'] as const),
          ]}
        >
          <MembershipIsland />
        </PageTexts>
      </SessionProvider>
    </ToastProvider>,
  );
  return api;
};
const redeem = async (): Promise<void> => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Đổi điểm' })[0]!);
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText(/Shop trừ 60 điểm/)).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đổi điểm' }));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the points of a member', () => {
  it('redeems a voucher once, also when the first answer got lost', async () => {
    const answers = [refusal(503, 'UNAVAILABLE'), { body: itemOf() }];
    const { callsOf } = open({
      [MEMBERSHIP]: () => ({ body: membershipOf(answers.length > 0 ? {} : { wallet: [itemOf()] }) }),
      [REDEEM]: () => answers.shift() ?? {},
    });
    expect(await screen.findByText('Cần thêm 30 điểm.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Đổi điểm' })[1]).toBeDisabled();
    await redeem();
    await waitFor(() => {
      expect(callsOf(REDEEM)).toHaveLength(1);
    });
    await redeem();
    expect(await screen.findByText('MU-THU')).toBeInTheDocument();
    const [first, second] = callsOf(REDEEM);
    expect(first).toEqual({ rewardKey: 'fixed-60', requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(second).toEqual(first);
  });

  it('words each line of the history', async () => {
    open({
      [MEMBERSHIP]: {
        body: membershipOf({
          history: [
            entryOf(9, 'redeem', -60, { rewardKey: 'fixed-60' }),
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
    expect(await screen.findByText('Voucher giảm 50.000 ₫', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Trúng 5 điểm')).toBeInTheDocument();
    expect(screen.getByText('Chúc may mắn')).toBeInTheDocument();
    expect(screen.getByText('Tính lại điểm: đơn #21')).toBeInTheDocument();
    expect(screen.getByText('756.500 ₫ tiền hàng đã thanh toán')).toBeInTheDocument();
    expect(screen.getByText('Thưởng đánh giá sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Cộng điểm ngày 24/12/2026')).toBeInTheDocument();
  });

  it('sends a gift to an address of the account', async () => {
    const shipping = {
      ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', ward: 'Phường Bến Nghé' },
      ...{ district: null, city: 'Thành phố Hồ Chí Minh', note: null },
    };
    const delivery = 'POST /api/v1/loyalty/gifts/2/delivery';
    const { callsOf } = open({
      [MEMBERSHIP]: { body: membershipOf({ wallet: [GIFT] }) },
      'GET /api/v1/addresses': { body: [{ id: 3, label: 'Nhà', version: 1, delivery: null, shipping }] },
      'GET /api/v1/shipping/config': { body: { hasAreas: false, codLimitVnd: 1, mapStyleUrl: null } },
      'GET /api/v1/shipping/showroom': { body: { showroom: null } },
      [delivery]: { body: { ...GIFT, status: 'requested' } },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Đăng ký giao quà' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi địa chỉ cho shop' }));
    await waitFor(() => {
      expect(callsOf(delivery)).toEqual([
        {
          shipping: {
            ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử' },
            ...{ ward: 'Phường Bến Nghé', city: 'Thành phố Hồ Chí Minh' },
          },
        },
      ]);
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
});
