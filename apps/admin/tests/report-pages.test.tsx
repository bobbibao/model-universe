import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { reportRows } from '../src/features/reports/utils/report-file';
import { findCustomers } from '../src/features/reports/utils/statistics';
import { customerRows, placedOrderRows, productStatisticsRows } from '../src/features/reports/utils/statistics-file';
import { toCsv } from '../src/lib/utils/csv';
import { isPeriod, lastDays, lastMonth, readPeriod, thisYear, yesterday } from '../src/lib/dates/period';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { refundOf, refundPage } from './order-fixtures';
import { openAdmin } from './render-admin';
import {
  customerOf,
  customerStatistics,
  placedOrders,
  productStatistics,
  reportOf,
  summaryOf,
} from './report-fixtures';

const DRAWN = 'biểu đồ';
vi.mock('react-apexcharts', () => ({ default: () => <p>{DRAWN}</p> }));

const STATS = {
  ...{ toConfirm: 3, processing: 1, unpaidOrders: 2, receivableVnd: 1_500_000, cancellationRequests: 0, shipping: 4 },
};
const work = {
  'GET orders/stats': () => ({ body: STATS }),
  'GET products': () => ({ body: { items: [], total: 6, page: 1, perPage: 1 } }),
};
const ownerWork = {
  ...work,
  'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['finance'] } }),
  'GET notifications/alerts': () => ({ body: { items: [], total: 5, page: 1, perPage: 1 } }),
  'GET refunds': () => ({
    body: refundPage(refundOf(), { refunds: [refundOf(), refundOf({ id: 5, status: 'completed' })] }),
  }),
  'GET reports/business': () => ({ body: reportOf() }),
};

describe('dashboard', () => {
  it('links each piece of work to its list', async () => {
    stubAdminApi(ownerWork);
    openAdmin('/dashboard');

    const tile = async (name: RegExp) => screen.findByRole('link', { name });
    expect(await tile(/Chờ xác nhận\s*3/)).toHaveAttribute('href', '/orders?attention=to_confirm');
    expect(await tile(/Hoàn tiền\s*1/)).toHaveAttribute('href', '/finance/refunds');
    expect(await tile(/Cảnh báo\s*5/)).toHaveAttribute('href', '/alerts');
    expect(await tile(/Hết hàng\s*6/)).toHaveAttribute('href', '/products?stock=0');
  });

  it('shows staff the work, and asks the server for nothing an admin alone may read', async () => {
    const calls = stubAdminApi({ ...work, 'GET me': () => ({ body: signedIn('STAFF') }) });
    openAdmin('/dashboard');

    expect(await screen.findByRole('link', { name: /Chờ xác nhận/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Hoàn tiền|Cảnh báo/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Kết quả kinh doanh')).not.toBeInTheDocument();
    expect(calls.filter(({ call }) => /reports|refunds|alerts$/.test(call))).toEqual([]);
  });

  it('says why the profit is not known instead of showing 0', async () => {
    stubAdminApi(ownerWork);
    openAdmin('/dashboard?from=2026-12-01&to=2026-12-24');

    expect(await screen.findByText(/3 sản phẩm thiếu giá vốn · 2 đơn chưa rà soát chi phí/)).toBeInTheDocument();
    expect(screen.getAllByText('Chưa đủ dữ liệu')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Đối soát đơn hàng' })).toHaveAttribute(
      'href',
      '/finance?tab=orders&from=2026-12-01&to=2026-12-24',
    );
  });

  it('shows the profit of a period with every cost known', async () => {
    const { quality } = summaryOf();
    const current = summaryOf({
      ...{ profitVnd: 1_234_000, cogsVnd: 1_766_000, marginPercent: 37.39 },
      quality: { ...quality, missingCostUnits: 0, unreviewedOrders: 0 },
    });
    stubAdminApi({ ...ownerWork, 'GET reports/business': () => ({ body: reportOf({ current }) }) });
    openAdmin('/dashboard');

    expect(await screen.findAllByText(/1\.234\.000/)).toHaveLength(2);
    expect(screen.getByText(/37,4%/)).toBeInTheDocument();
    expect(screen.queryByText(/còn điểm cần đối chiếu/)).not.toBeInTheDocument();
  });

  it('shows which period it is, also after a click and at an address of its own', async () => {
    stubAdminApi(ownerWork);
    openAdmin('/dashboard');
    const user = userEvent.setup();
    const buttons = within(await screen.findByRole('group', { name: 'Khoảng thời gian' }));
    const pressed = () => buttons.getAllByRole('button', { pressed: true }).map(({ textContent }) => textContent);
    expect(pressed()).toContain('Tháng này');
    await user.click(buttons.getByRole('button', { name: 'Hôm qua' }));
    await waitFor(() => {
      expect(
        within(screen.getByRole('group', { name: 'Khoảng thời gian' })).getByRole('button', { name: 'Hôm qua' }),
      ).toHaveAttribute('aria-pressed', 'true');
    });
    expect(
      within(screen.getByRole('group', { name: 'Khoảng thời gian' })).getByRole('button', { name: 'Tháng này' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('asks for the chosen days, and refuses a period that ends before it starts', async () => {
    const calls = stubAdminApi(ownerWork);
    const { address } = openAdmin('/dashboard?from=2026-12-01&to=2026-12-24');
    const from = await screen.findByLabelText(/Từ ngày/);
    const apply = screen.getByRole('button', { name: 'Áp dụng' });

    await userEvent.clear(from);
    await userEvent.type(from, '2026-12-30');
    await userEvent.click(apply);
    expect(await screen.findByText('Chọn từ 1 đến 366 ngày.')).toBeInTheDocument();

    await userEvent.clear(from);
    await userEvent.type(from, '2026-12-10');
    await userEvent.click(apply);
    await waitFor(() => {
      expect(address()).toBe('/dashboard?from=2026-12-10&to=2026-12-24');
    });
    const asked = calls.filter(({ call }) => call === 'GET reports/business').map(({ search }) => search);
    expect(asked).toEqual(['?from=2026-12-01&to=2026-12-24', '?from=2026-12-10&to=2026-12-24']);
  });
});

describe('analytics', () => {
  const answers = {
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'GET reports/monthly': () => ({
      body: [{ month: '2026-12', revenueVnd: 5_000_000, orders: 9, discountVnd: 0, newCustomers: 2, importCostVnd: 0 }],
    }),
    'GET reports/best-products': () => ({
      body: [{ productId: 3, name: 'HG Aerial', quantity: 4, revenueVnd: 1_800_000 }],
    }),
    'GET reports/best-customers': () => ({ body: [] }),
    'GET reports/distributions': () => ({
      body: {
        orderStatus: [{ label: 'DELIVERED', value: 4 }],
        categoryShare: [{ label: 'Gunpla', value: 4 }],
        stockAvailability: { inStock: 7, outOfStock: 1 },
        userRoles: [{ label: 'USER', value: 3 }],
      },
    }),
  };

  it('shows the best sellers and asks again for another span', async () => {
    const calls = stubAdminApi(answers);
    const { address } = openAdmin('/analytics?tab=months&months=99');

    expect(await screen.findByRole('link', { name: 'HG Aerial' })).toHaveAttribute('href', '/products/3');
    expect(screen.getByText('Chưa có khách mua hàng bằng tài khoản.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('combobox', { name: 'Khoảng thời gian' }));
    await userEvent.click(await screen.findByRole('option', { name: '24 tháng gần đây' }));
    await waitFor(() => {
      expect(address()).toBe('/analytics?tab=months&months=24');
    });
    const spans = calls.filter(({ call }) => call === 'GET reports/monthly').map(({ search }) => search);
    expect(spans).toEqual(['?months=12', '?months=24']);
  });

  it('opens on the orders of a period, and keeps the days on another tab', async () => {
    const calls = stubAdminApi({
      ...answers,
      'GET reports/placed-orders': () => ({ body: placedOrders }),
      'GET reports/products': () => ({ body: productStatistics }),
    });
    const { address } = openAdmin('/analytics?from=2026-12-01&to=2026-12-24');

    expect(await screen.findByText('15% số đơn trên lượt ghé')).toBeInTheDocument();
    expect(screen.getByText('Mã riêng của thành viên')).toBeInTheDocument();
    expect(screen.getByText('Khách đổi ý, không muốn mua nữa')).toBeInTheDocument();
    const hours = screen.getByRole('region', { name: 'Bản đồ giờ đặt đơn' });
    const sunday = within(within(hours).getByRole('row', { name: /^Chủ nhật/ })).getAllByRole('cell');
    expect(sunday.map((cell) => cell.textContent)).toEqual(
      Array.from({ length: 24 }, (_, hour) => (hour === 21 ? '3' : '0')),
    );
    expect(screen.getByRole('row', { name: /^Trả đủ giá 2 14\.000\.000\s₫ 7\.000\.000\s₫ 1,5$/ })).toBeInTheDocument();
    await userEvent.click(screen.getByText('Số liệu từng ngày'));
    expect(screen.getByRole('region', { name: 'Số liệu từng ngày' })).toHaveTextContent('01/12/2026');
    await userEvent.click(screen.getByRole('tab', { name: 'Sản phẩm' }));

    expect(await screen.findByText(/Bán 4 chiếc trong 90 ngày qua/)).toBeInTheDocument();
    expect(address()).toBe('/analytics?tab=products&from=2026-12-01&to=2026-12-24');
    const asked = calls.filter(({ call }) => call.startsWith('GET reports')).map(({ call, search }) => call + search);
    expect(asked).toEqual([
      'GET reports/placed-orders?from=2026-12-01&to=2026-12-24',
      'GET reports/products?from=2026-12-01&to=2026-12-24',
    ]);
  });

  it('finds the customers of a segment', async () => {
    stubAdminApi({ ...answers, 'GET reports/customers': () => ({ body: customerStatistics }) });
    const { address } = openAdmin('/analytics?tab=customers');

    const table = await screen.findByRole('region', { name: 'Danh sách khách hàng' });
    expect(table).toHaveTextContent('Lê Bảo');
    await userEvent.click(screen.getByRole('button', { name: 'Có nguy cơ rời (1)' }));
    await waitFor(() => {
      expect(address()).toBe('/analytics?tab=customers&group=at_risk');
    });
    expect(table).not.toHaveTextContent('Lê Bảo');
    expect(table).toHaveTextContent('Nguyễn Đức Ân');
    expect(screen.getByRole('button', { name: 'Tải 1 khách (CSV)' })).toBeEnabled();
  });
});

describe('period', () => {
  // 01:00 on the 24th in Vietnam, still the 23rd in UTC.
  const NOW = new Date('2026-12-23T18:00:00.000Z');

  it('counts days of the calendar of the shop', () => {
    expect(readPeriod(new URLSearchParams(), NOW)).toEqual({ from: '2026-12-01', to: '2026-12-24' });
    expect(lastDays(30, NOW)).toEqual({ from: '2026-11-25', to: '2026-12-24' });
    expect(yesterday(NOW)).toEqual({ from: '2026-12-23', to: '2026-12-23' });
    expect(lastMonth(NOW)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(isPeriod(thisYear(new Date('2028-12-31T05:00:00Z')))).toBe(true);
  });

  it.each([
    [{ from: '2026-01-01', to: '2027-01-01' }, true],
    [{ from: '2026-01-01', to: '2027-01-02' }, false],
    [{ from: '2026-12-24', to: '2026-12-23' }, false],
    [{ from: '24/12/2026', to: '2026-12-24' }, false],
  ])('%j holds: %s', (period, isValid) => {
    expect(isPeriod(period)).toBe(isValid);
  });
});

describe('report file', () => {
  it('leaves an unknown figure empty and never writes a formula', () => {
    const current = summaryOf({
      topProductsByRevenue: [{ productId: 1, name: '=HYPERLINK("x")', quantity: 1, merchandiseVnd: 5 }],
    });
    const lines = toCsv(reportRows(reportOf({ current }))).split('\r\n');

    expect(lines).toContain('Doanh thu thuần\t3300000\t3000000\t10');
    expect(lines).toContain('Lợi nhuận theo chi phí ghi nhận\t');
    expect(lines).toContain(`"'=HYPERLINK(""x"")"\t1\t5`);
    expect(lines).toContain('3 sản phẩm thiếu giá vốn');
  });

  it('writes the statistics with the words of the page', () => {
    const orders = toCsv(placedOrderRows(placedOrders)).split('\r\n');
    expect(orders).toContain('Đơn đặt\t3\t2\t50');
    expect(orders).toContain('Mã thành viên\t1\t50000');
    expect(orders).toContain('Từ 10 tr\t1\t12000000');
    expect(toCsv(productStatisticsRows(productStatistics))).toContain('Zaku II\t0\t1\t900000\t\t7');
  });

  it('holds only the customers on the screen', () => {
    const { customers } = customerStatistics;
    const found = findCustomers(customers, { segment: null, words: ' duc an' });
    expect(found.map(({ userId }) => userId)).toEqual([2]);
    expect(findCustomers(customers, { segment: 'new', words: 'duc an' })).toEqual([]);

    const file = toCsv(customerRows(customerStatistics, found));
    expect(file).toContain('Nguyễn Đức Ân');
    expect(file).not.toContain('Lê Bảo');
    expect(toCsv(customerRows(customerStatistics, [customerOf({ name: '=1+1' })]))).toContain("'=1+1");
  });
});
