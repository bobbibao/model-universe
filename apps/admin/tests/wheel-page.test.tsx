import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const POINTS = {
  ...{ id: 1, label: '+2 điểm', weight: 300, validDays: 7, isActive: true },
  prize: { kind: 'points', points: 2 },
};
const VOUCHER = {
  ...{ id: 2, label: 'Giảm 3%', weight: 100, validDays: 7, isActive: true },
  prize: { kind: 'voucher', percent: 3, maxDiscountVnd: 50_000, minOrderVnd: 500_000 },
};
const OFF = { ...POINTS, id: 3, label: 'Quà Tết', weight: 600, isActive: false };
const termsOf = ({ label, weight, validDays, isActive, prize }: typeof POINTS | typeof VOUCHER) => ({
  ...{ label, weight, validDays, isActive, prize },
});
const STATISTICS = {
  ...{ from: '2026-12-01', to: '2026-12-02', players: 3 },
  prizes: [
    {
      ...{ label: '+2 điểm', kind: 'points', wins: 3, points: 6 },
      ...{ vouchers: 0, usedVouchers: 0, discountVnd: 0, revenueVnd: 0 },
    },
    {
      ...{ label: 'Giảm 3%', kind: 'voucher', wins: 1, points: 0 },
      ...{ vouchers: 1, usedVouchers: 1, discountVnd: 45_000, revenueVnd: 1_455_000 },
    },
  ],
  days: [
    { day: '2026-12-01', spins: 4 },
    { day: '2026-12-02', spins: 0 },
  ],
};

const openPage = (path = '/loyalty/wheel', answers: Parameters<typeof stubAdminApi>[0] = {}) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    'GET wheel/prizes': () => ({ body: [POINTS, VOUCHER, OFF] }),
    'GET wheel/statistics': () => ({ body: STATISTICS }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  return { calls, sent, user: userEvent.setup(), ...openAdmin(path) };
};
const rowOf = async (label: string) =>
  within((await screen.findByRole('button', { name: `Sửa giải ${label}` })).closest('tr') as HTMLElement);

afterEach(() => {
  vi.unstubAllGlobals();
});

it('counts the chance among the prizes on the wheel only', async () => {
  openPage();
  expect((await rowOf('+2 điểm')).getByText('75%')).toBeInTheDocument();
  const voucher = await rowOf('Giảm 3%');
  expect(voucher.getByText('25%')).toBeInTheDocument();
  expect(voucher.getByText(/^Giảm 3%, tối đa 50\.000/)).toHaveTextContent('Dùng trong 7 ngày');
  expect((await rowOf('Quà Tết')).getByText('0%')).toBeInTheDocument();
  expect(screen.getByText(/^2\/12 giải trên vòng quay/)).toHaveTextContent(/1,5 điểm và nhiều nhất 12\.500/);
});

it('keeps the name true to the prize until somebody writes an own one', async () => {
  const { sent, user } = openPage(undefined, { 'PUT wheel/prizes/2': () => ({ body: VOUCHER }) });
  await user.click(await screen.findByRole('button', { name: 'Sửa giải Giảm 3%' }));
  const form = within(await screen.findByRole('dialog'));
  const percent = form.getByRole('textbox', { name: /Giảm giá \(%\)/ });
  await user.clear(percent);
  await user.type(percent, '30');
  await user.click(form.getByRole('button', { name: 'Lưu giải' }));
  expect(await form.findByText('Từ 1 đến 25.')).toBeInTheDocument();
  expect(sent('PUT wheel/prizes/2')).toEqual([]);

  await user.clear(percent);
  await user.type(percent, '5');
  const name = form.getByRole('textbox', { name: /Tên trên vòng quay/ });
  expect(name).toHaveValue('Giảm 5%');
  await user.type(name, ' Tết');
  await user.clear(percent);
  await user.type(percent, '6');
  expect(name).toHaveValue('Giảm 5% Tết');
  const weight = form.getByRole('textbox', { name: /Số phần/ });
  await user.clear(weight);
  await user.type(weight, '700');
  expect(form.getByText(/Tỉ lệ trúng: 70%/)).toBeInTheDocument();
  await user.click(form.getByRole('button', { name: 'Lưu giải' }));
  await waitFor(() => {
    expect(sent('PUT wheel/prizes/2')).toEqual([
      { ...termsOf(VOUCHER), label: 'Giảm 5% Tết', weight: 700, prize: { ...VOUCHER.prize, percent: 6 } },
    ]);
  });
});

it('adds a prize, and says why there is no room for it', async () => {
  const { sent, user } = openPage(undefined, {
    'POST wheel/prizes': () => ({ status: 400, body: { code: 'invalid', message: '-', reason: 'WHEEL_FULL' } }),
  });
  await user.click(await screen.findByRole('button', { name: 'Thêm giải' }));
  const form = within(await screen.findByRole('dialog'));
  await user.click(form.getByRole('combobox', { name: /Loại giải/ }));
  await user.click(await screen.findByRole('option', { name: 'Miễn phí vận chuyển' }));
  await user.click(form.getByRole('button', { name: 'Lưu giải' }));
  expect(await form.findByText(/chỉ đủ chỗ cho 12 giải/)).toBeInTheDocument();
  expect(sent('POST wheel/prizes')).toEqual([
    {
      ...{ label: 'Freeship 30K', weight: 50, validDays: 7, isActive: true },
      prize: { kind: 'freeship', maxShippingVnd: 30_000, minOrderVnd: 500_000 },
    },
  ]);
});

it('turns a prize off and deletes one after a question', async () => {
  let prizes = [POINTS, VOUCHER, OFF];
  const { sent, user } = openPage(undefined, {
    'GET wheel/prizes': () => ({ body: prizes }),
    'PUT wheel/prizes/1': () => ({ body: POINTS }),
    'DELETE wheel/prizes/3': () => {
      prizes = [POINTS, VOUCHER];
      return { status: 204 };
    },
  });
  await user.click(await screen.findByRole('button', { name: 'Tắt giải +2 điểm' }));
  await waitFor(() => {
    expect(sent('PUT wheel/prizes/1')).toEqual([{ ...termsOf(POINTS), isActive: false }]);
  });
  expect(await screen.findByText('Đã gỡ khỏi vòng quay: +2 điểm.')).toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Xóa giải Quà Tết' }));
  const dialog = within(await screen.findByRole('alertdialog'));
  expect(sent('DELETE wheel/prizes/3')).toHaveLength(0);
  await user.click(dialog.getByRole('button', { name: 'Xóa giải' }));
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Sửa giải Quà Tết' })).not.toBeInTheDocument();
  });
  expect(sent('DELETE wheel/prizes/3')).toHaveLength(1);
});

it('shows what the wheel gave in the period of the address', async () => {
  const { calls } = openPage('/loyalty/wheel?tab=statistics&from=2026-12-01&to=2026-12-02');
  expect(await screen.findByText('3 khách tham gia')).toBeInTheDocument();
  expect(screen.getByText('1/1 mã đã dùng')).toBeInTheDocument();
  expect(screen.getByText('3 (75%)')).toBeInTheDocument();
  const asked = calls.find(({ call }) => call === 'GET wheel/statistics')?.search;
  expect(Object.fromEntries(new URLSearchParams(asked))).toEqual({ from: '2026-12-01', to: '2026-12-02' });
});
