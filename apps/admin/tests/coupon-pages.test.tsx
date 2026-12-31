import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const openPage = (path: string, answers: Answers) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  return { calls, sent, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const coupon = {
  id: 1,
  code: 'ZAKU15',
  title: 'Mừng năm mới',
  description: null,
  kind: 'standard',
  source: 'admin',
  ownerUserId: null,
  isActive: true,
  startsAt: '2026-01-01T02:03:04.000Z',
  expiresAt: '2099-12-31T16:59:59.000Z',
  benefitType: 'discount',
  discountPercent: 15,
  fixedAmountVnd: 0,
  maxDiscountVnd: 90_000,
  maxShippingVnd: null,
  minOrderVnd: 500_000,
  cartType: 'any',
  eligibleSkus: ['ZK-1', 'ZK-2'],
  excludedSkus: null,
  minTier: null,
  isClaimRequired: false,
  claimLimit: null,
  claimedCount: 0,
  isPublic: true,
  isProfitGuarded: true,
  usageLimit: 20,
  usageCount: 3,
  budgetVnd: 1_000_000,
  budgetUsedVnd: 120_000,
  usedAt: null,
  createdAt: '2026-01-01T02:00:00.000Z',
};
const reward = { ...coupon, id: 2, code: 'MU-GIFT', source: 'loyalty', kind: 'member', ownerUserId: 3 };
const pageOf = (...items: readonly object[]) => ({ body: { items, page: 1, perPage: 20, total: items.length } });

const TERMS = {
  code: 'ZAKU15',
  title: 'Mừng năm mới',
  description: null,
  kind: 'standard',
  benefitType: 'discount',
  discountPercent: 15,
  maxDiscountVnd: 90_000,
  maxShippingVnd: null,
  minOrderVnd: 500_000,
  cartType: 'any',
  eligibleSkus: ['ZK-1', 'ZK-2'],
  excludedSkus: [],
  minTier: null,
  usageLimit: 20,
  budgetVnd: 1_000_000,
  isClaimRequired: false,
  claimLimit: null,
  isPublic: true,
  isProfitGuarded: true,
  isActive: true,
  startsAt: coupon.startsAt,
  expiresAt: coupon.expiresAt,
};

it('changes one term and leaves every other one as it was, to the second', async () => {
  const { sent, user } = openPage('/coupons', {
    'GET coupons': () => pageOf(coupon, reward),
    'PUT coupons/1': () => ({ body: coupon }),
  });
  expect(
    await screen.findByText('Tối đa 90.000 ₫ · Đơn từ 500.000 ₫', { selector: 'tr:first-child span' }),
  ).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Sửa mã MU-GIFT' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Sửa mã ZAKU15' }));
  const form = within(await screen.findByRole('dialog'));
  const percent = form.getByRole('textbox', { name: /Giảm giá \(%\)/ });
  await user.clear(percent);
  await user.type(percent, '30');
  await user.click(form.getByRole('button', { name: 'Lưu mã' }));
  expect(await form.findByText('Từ 8 đến 25%.')).toBeInTheDocument();
  expect(sent('PUT coupons/1')).toEqual([]);

  await user.clear(percent);
  await user.type(percent, '20');
  await user.click(form.getByRole('button', { name: 'Lưu mã' }));
  await waitFor(() => {
    expect(sent('PUT coupons/1')).toEqual([{ ...TERMS, discountPercent: 20 }]);
  });
  expect(await screen.findByText('Đã lưu mã ZAKU15.')).toBeInTheDocument();
});

it('adds a free shipping code and keeps the form when the code is taken', async () => {
  const { sent, user } = openPage('/coupons', {
    'GET coupons': () => pageOf(),
    'POST coupons': () => ({
      status: 409,
      body: { code: 'conflict', message: '-', reason: 'COUPON_CODE_TAKEN' },
    }),
  });
  await user.click(await screen.findByRole('button', { name: 'Thêm mã' }));
  const form = within(await screen.findByRole('dialog'));
  await user.type(form.getByRole('textbox', { name: /Tiền tố/ }), 'ship');
  await user.click(form.getByRole('button', { name: 'Tạo mã' }));
  expect(form.getByRole('textbox', { name: /^Mã/ }).getAttribute('value')).toMatch(/^SHIP[A-Z2-9]{8}$/);
  await user.clear(form.getByRole('textbox', { name: /^Mã/ }));
  await user.type(form.getByRole('textbox', { name: /^Mã/ }), 'ship30');
  await user.type(form.getByRole('textbox', { name: /Tiêu đề/ }), 'Freeship');
  await user.click(form.getByRole('combobox', { name: /Loại ưu đãi/ }));
  await user.click(await screen.findByRole('option', { name: 'Miễn phí vận chuyển' }));
  await user.click(form.getByRole('button', { name: 'Lưu mã' }));
  expect(sent('POST coupons')).toEqual([]);
  await user.type(form.getByRole('textbox', { name: /Giảm phí vận chuyển/ }), '30000');
  await user.click(form.getByRole('button', { name: 'Lưu mã' }));
  expect(await form.findByText('Đã có mã ưu đãi trùng tên này.')).toBeInTheDocument();
  expect(sent('POST coupons')).toEqual([
    expect.objectContaining({
      ...{ code: 'SHIP30', benefitType: 'freeship', maxShippingVnd: 30_000, discountPercent: 0 },
      ...{ maxDiscountVnd: null, minOrderVnd: 0, usageLimit: null, budgetVnd: null },
      startsAt: expect.stringMatching(/T17:00:00\.000Z$/),
      expiresAt: expect.stringMatching(/T16:59:00\.000Z$/),
    }),
  ]);
});

it('says why a used code cannot be deleted and clears the alert when starting another action', async () => {
  const { user } = openPage('/coupons', {
    'GET coupons': () => pageOf(coupon),
    'DELETE coupons/1': () => ({ status: 409, body: { code: 'conflict', message: '-', reason: 'COUPON_IN_USE' } }),
  });
  await user.click(await screen.findByRole('button', { name: 'Xóa mã ZAKU15' }));
  const dialog = within(await screen.findByRole('alertdialog'));
  await user.click(dialog.getByRole('button', { name: 'Xóa mã' }));
  expect(await screen.findByText(/Hãy tạm dừng thay vì xóa/)).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Thêm mã' }));
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
  expect(screen.queryByText(/Hãy tạm dừng thay vì xóa/)).not.toBeInTheDocument();
});

it('asks for the codes the address describes', async () => {
  const { calls } = openPage('/coupons?q=zaku&status=inactive&sort=code&direction=asc&page=2', {
    'GET coupons': () => pageOf(coupon),
  });
  await screen.findByRole('button', { name: 'Sửa mã ZAKU15' });
  const search = calls.find(({ call }) => call === 'GET coupons')?.search;
  expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
    ...{ search: 'zaku', status: 'inactive', sort: 'code', direction: 'asc', page: '2', perPage: '10' },
  });
});
