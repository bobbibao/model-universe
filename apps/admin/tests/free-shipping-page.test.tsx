import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const CODE = {
  ...{ id: 1, code: 'FREESHIP10', title: 'Giảm phí vận chuyển', description: null, kind: 'standing' },
  ...{ source: 'admin', ownerUserId: null, isActive: true, startsAt: '2026-01-01T02:00:00.000Z' },
  ...{ expiresAt: '2099-12-31T16:59:59.000Z', benefitType: 'freeship', discountPercent: 0, fixedAmountVnd: 0 },
  ...{ maxDiscountVnd: null, maxShippingVnd: 10_000, minOrderVnd: 500_000, cartType: 'any', eligibleSkus: null },
  ...{ excludedSkus: null, minTier: null, isClaimRequired: false, claimLimit: null, claimedCount: 0, isPublic: true },
  ...{ isProfitGuarded: false, usageLimit: null, usageCount: 12, budgetVnd: null, budgetUsedVnd: 0, usedAt: null },
  createdAt: '2026-01-01T02:00:00.000Z',
};
const REWARDS = [
  { maxShippingVnd: 30_000, points: 35, minOrderVnd: 500_000, isActive: true },
  { maxShippingVnd: 50_000, points: 60, minOrderVnd: 2_000_000, isActive: true },
];
const prizeOf = (id: number, label: string, kind: string, isActive = true) => ({
  ...{ id, label, weight: 100, validDays: 7, isActive, prize: { kind, maxShippingVnd: 20_000, minOrderVnd: 0 } },
});

const openPage = (answers: Parameters<typeof stubAdminApi>[0] = {}) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    'GET coupons': () => ({ body: { items: [CODE], page: 1, perPage: 50, total: 1 } }),
    'GET loyalty/free-shipping': () => ({ body: REWARDS }),
    'GET wheel/prizes': () => ({
      body: [
        prizeOf(1, 'Freeship 20k', 'freeship'),
        prizeOf(2, 'Giảm 3%', 'voucher'),
        prizeOf(3, 'Cũ', 'freeship', false),
      ],
    }),
    'PUT loyalty/free-shipping': (body) => ({ body: (body as { readonly rewards: unknown }).rewards }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  return { calls, sent, user: userEvent.setup(), ...openAdmin('/free-shipping') };
};
const levels = async () =>
  within(await screen.findByRole('list', { name: 'Các mức đổi điểm' })).getAllByRole('listitem');

afterEach(() => {
  vi.unstubAllGlobals();
});

it('shows every way to free shipping: codes for everybody, points, and the wheel', async () => {
  const { calls } = openPage();
  expect(await screen.findByText('FREESHIP10')).toBeInTheDocument();
  expect(screen.getByText(/Tới 10\.000/)).toBeInTheDocument();
  const asked = new URLSearchParams(calls.find(({ call }) => call === 'GET coupons')?.search);
  expect([asked.get('benefitType'), asked.get('isForEverybody')]).toEqual(['freeship', 'true']);
  expect(await levels()).toHaveLength(2);
  // Only what can be won now.
  expect(screen.getByText('Freeship 20k')).toBeInTheDocument();
  expect(screen.queryByText('Giảm 3%')).not.toBeInTheDocument();
  expect(screen.queryByText('Cũ')).not.toBeInTheDocument();
});

it('saves what each level gives and costs, all at once', async () => {
  const { sent, user } = openPage();
  const [first, second] = await levels();
  const points = within(first!).getByRole('textbox', { name: /Số điểm/ });
  await user.clear(points);
  await user.type(points, '40 điểm');
  await user.click(within(second!).getByRole('switch', { name: 'Cho đổi mức 2' }));
  await user.click(screen.getByRole('button', { name: 'Lưu các mức' }));
  expect(await screen.findByText('Đã lưu các mức đổi điểm.')).toBeInTheDocument();
  expect(sent('PUT loyalty/free-shipping')).toEqual([
    {
      rewards: [
        { ...REWARDS[0], points: 40 },
        { ...REWARDS[1], isActive: false },
      ],
    },
  ]);
});

it('sends nothing while a level is not filled in, or stands there twice', async () => {
  const { sent, user } = openPage();
  await levels();
  await user.click(screen.getByRole('button', { name: 'Thêm mức' }));
  const added = (await levels())[2]!;
  await user.click(screen.getByRole('button', { name: 'Lưu các mức' }));
  expect(within(added).getByText('Nhập số điểm từ 1.')).toBeInTheDocument();
  expect(within(added).getByText(/^Nhập số tiền từ/)).toBeInTheDocument();
  await user.type(within(added).getByRole('textbox', { name: /Giảm phí vận chuyển tới/ }), '30000');
  await user.type(within(added).getByRole('textbox', { name: /Số điểm/ }), '10');
  await user.click(screen.getByRole('button', { name: 'Lưu các mức' }));
  expect(within(added).getByText('Mức này đã có ở dòng khác.')).toBeInTheDocument();
  expect(sent('PUT loyalty/free-shipping')).toEqual([]);

  await user.click(within(added).getByRole('button', { name: 'Bỏ mức 3' }));
  await user.click(screen.getByRole('button', { name: 'Lưu các mức' }));
  await waitFor(() => {
    expect(sent('PUT loyalty/free-shipping')).toEqual([{ rewards: REWARDS }]);
  });
});

it('starts a code for a sale as free shipping for everybody', async () => {
  const { user } = openPage();
  await user.click(await screen.findByRole('button', { name: 'Thêm mã cho đợt sale' }));
  const form = within(await screen.findByRole('dialog'));
  expect(form.getByRole('textbox', { name: /vận chuyển/i })).toBeInTheDocument();
});
