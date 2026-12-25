import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { product, row } from './catalog-fixtures';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { orderOf, returnOf } from './order-fixtures';
import { openAdmin } from './render-admin';
import { deliveryOf } from './shipping-fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

const pick = async (user: ReturnType<typeof userEvent.setup>, label: RegExp, option: RegExp): Promise<void> => {
  await user.click(await screen.findByLabelText(label));
  await user.click(await screen.findByRole('option', { name: option }));
};

describe('admin same-work parity', () => {
  it('links order recipient to customer page for admin and shows collection form on unpaid delivered COD order', async () => {
    const deliveredCod = orderOf({
      id: 31,
      userId: 77,
      status: 'DELIVERED',
      paymentPlan: null,
      paymentStatus: 'PENDING',
      outstandingVnd: 500_000,
    });
    stubAdminApi({
      'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['finance'] } }),
      'GET orders/31': () => ({ body: deliveredCod }),
      'GET notifications/orders/31': () => ({ body: { alerts: [], customerNotices: [] } }),
      'GET orders/31/shipments': () => ({ body: deliveryOf() }),
    });

    openAdmin('/orders/31');
    const customerLink = await screen.findByRole('link', { name: 'An Nguyễn' });
    expect(customerLink).toHaveAttribute('href', '/customers/77');
    expect(screen.getByRole('heading', { name: 'Thanh toán' })).toBeInTheDocument();
  });

  it('does not link order recipient to customer page for staff', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('STAFF') }),
      'GET orders/31': () => ({ body: orderOf({ id: 31, userId: 77 }) }),
      'GET notifications/orders/31': () => ({ body: { alerts: [], customerNotices: [] } }),
      'GET orders/31/shipments': () => ({ body: deliveryOf() }),
    });

    openAdmin('/orders/31');
    expect(await screen.findByText(/An Nguyễn/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'An Nguyễn' })).not.toBeInTheDocument();
  });

  it('shows Outlet badge on outlet products in the product list', async () => {
    const outletItem = row(9, { name: 'RG Nu Outlet', salesChannel: 'outlet', stock: 3 });
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET products': () => ({
        body: {
          items: [outletItem],
          page: 1,
          perPage: 20,
          total: 1,
          summary: { models: 1, products: 1, stock: 3, stockLevels: [3] },
        },
      }),
      'GET categories': () => ({ body: [] }),
      'GET condition-nodes': () => ({ body: [] }),
    });

    openAdmin('/products');
    expect(await screen.findByText('Outlet')).toBeInTheDocument();
  });

  it('validates stock adjustment preview, bounds and 5-char other note', async () => {
    const user = userEvent.setup();
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET products/5': () => ({ body: product({ stock: 3 }) }),
      'GET categories': () => ({ body: [] }),
      'GET condition-nodes': () => ({ body: [] }),
      'GET suppliers/options': () => ({ body: [] }),
      'GET products/5/stock-adjustments': () => ({ body: [] }),
      'POST products/5/stock-adjustments': () => ({ body: {} }),
    });

    openAdmin('/products/5');
    await user.click(await screen.findByRole('button', { name: 'Điều chỉnh tồn kho' }));
    expect(await screen.findByText(/Tồn hiện tại: 3/)).toBeInTheDocument();

    await pick(user, /Cách điều chỉnh/, /Cộng thêm/);
    const qtyInput = screen.getByLabelText(/Số lượng cộng thêm/);
    await user.type(qtyInput, '1');
    expect(screen.getByText(/Tồn hiện tại: 3 → 4/)).toBeInTheDocument();

    await user.clear(qtyInput);
    await user.type(qtyInput, '0');
    await user.click(screen.getByRole('button', { name: 'Lưu điều chỉnh' }));
    expect(await screen.findByText(/Nhập số khác 0/)).toBeInTheDocument();
    expect(calls.some((call) => call.call === 'POST products/5/stock-adjustments')).toBe(false);

    await user.clear(qtyInput);
    await user.type(qtyInput, '-5');
    expect(screen.getByText(/Tồn hiện tại: 3 → -2/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu điều chỉnh' }));
    expect(await screen.findByText(/Tồn sau điều chỉnh phải nằm trong khoảng 0 đến 100\.000/)).toBeInTheDocument();

    await user.clear(qtyInput);
    await user.type(qtyInput, '2');
    await pick(user, /Lý do/, /Lý do khác/);
    await user.type(within(screen.getByRole('dialog')).getByLabelText(/Ghi chú/), 'abc');
    await user.click(screen.getByRole('button', { name: 'Lưu điều chỉnh' }));
    expect(await screen.findByText(/ít nhất 5 ký tự/)).toBeInTheDocument();
    expect(calls.some((call) => call.call === 'POST products/5/stock-adjustments')).toBe(false);
  });

  it('links from sales page to marketing drafts', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET sales': () => ({
        body: {
          campaigns: [],
          weeklyRule: { isEnabled: false, dayOfWeek: 6, hour: 9, durationHours: 24, discountPercent: 10 },
        },
      }),
      'GET sales/candidates': () => ({ body: [] }),
    });

    openAdmin('/sales');
    const link = await screen.findByRole('link', { name: 'Bài đăng Facebook' });
    expect(link).toHaveAttribute('href', '/marketing');
  });

  it('rejects return intake refund amount above per-line cap before calling the API', async () => {
    const user = userEvent.setup();
    const calls = stubAdminApi({
      'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['finance'] } }),
      'GET returns/9': () => ({ body: returnOf({ id: 9, status: 'REQUESTED' }) }),
      'POST returns/9/review': () => ({ body: {} }),
    });

    openAdmin('/returns/9');
    await pick(user, /Tình trạng thực nhận/, /Đã mở/);
    const refundInput = screen.getByLabelText(/Đề xuất hoàn/);
    await user.clear(refundInput);
    await user.type(refundInput, '9999999');
    await user.click(screen.getByRole('button', { name: 'Ghi nhận đã nhận hàng' }));

    expect(await screen.findByText(/Không vượt quá/)).toBeInTheDocument();
    expect(calls.some((call) => call.call === 'POST returns/9/review')).toBe(false);
  });
});
