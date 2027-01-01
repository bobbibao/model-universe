import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { readCustomers } from '../src/features/reports/utils/customer-insights';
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
  'GET reports/waiting-work': () => ({
    body: {
      ...{ returns: 0, holds: 1, buybacks: 0, pawns: 0, partners: 4, partnerListings: 2, contacts: 0, pointClaims: 0 },
      ...{ priceApprovals: 7, applicationProposals: 0 },
    },
  }),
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

  it('shows every request and approval that waits, and leads to where it is answered', async () => {
    stubAdminApi({
      ...ownerWork,
      'POST agent/server/threads/search': () => ({ body: [{ thread_id: 'a' }, { thread_id: 'b' }] }),
    });
    openAdmin('/dashboard');

    const board = within(await screen.findByRole('region', { name: 'Yêu cầu và phê duyệt' }));
    expect(board.getByRole('link', { name: /Đối tác chờ duyệt\s*4/ })).toHaveAttribute('href', '/partners');
    expect(board.getByRole('link', { name: /Hàng đối tác chờ duyệt\s*2/ })).toHaveAttribute(
      'href',
      '/partner-listings',
    );
    expect(board.getByRole('link', { name: /Giá vốn chờ duyệt\s*7/ })).toHaveAttribute(
      'href',
      '/pricing/approvals?filter=pending',
    );
    expect(await board.findByRole('link', { name: /Đề xuất của AI\s*2/ })).toHaveAttribute('href', '/ai/inbox');
    expect(board.getByText('5 nhóm việc đang chờ bạn')).toBeInTheDocument();
    // What waits stands before what does not.
    const counts = board.getAllByRole('link').map((link) => Number(/\d+$/.exec(link.textContent)?.[0]));
    expect(counts.slice(0, 5).every((count) => count > 0)).toBe(true);
    expect(counts.slice(5).every((count) => count === 0)).toBe(true);
  });

  it('leaves the AI out while its service does not answer', async () => {
    stubAdminApi(ownerWork);
    openAdmin('/dashboard');
    const board = within(await screen.findByRole('region', { name: 'Yêu cầu và phê duyệt' }));
    expect(board.queryByRole('link', { name: /Đề xuất của AI/ })).not.toBeInTheDocument();
    expect(board.getByText('4 nhóm việc đang chờ bạn')).toBeInTheDocument();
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
    expect(screen.getByText('Lợi nhuận gộp').parentElement).toHaveTextContent(/1\.534\.000/);
    const revenueCell = within(screen.getByRole('region', { name: 'Tổng quan nhanh' })).getByText(
      'Doanh thu thuần',
    ).parentElement;
    expect(revenueCell).toHaveClass('min-w-0');
    expect(revenueCell?.querySelector('span')).toHaveClass('max-sm:text-base');
    expect(screen.getByText(/37,4%/)).toBeInTheDocument();
    expect(screen.queryByText(/còn điểm cần đối chiếu/)).not.toBeInTheDocument();
  });

  it('draws the measure somebody presses, and ranks the best sellers by what they press', async () => {
    stubAdminApi(ownerWork);
    openAdmin('/dashboard');
    const measures = within(await screen.findByRole('group', { name: 'Chỉ số của biểu đồ' }));
    expect(screen.getByRole('heading', { name: 'Doanh thu thuần theo ngày' })).toBeInTheDocument();
    await userEvent.click(measures.getByRole('button', { name: 'Chi phí' }));
    expect(screen.getByRole('heading', { name: 'Chi phí theo ngày' })).toBeInTheDocument();
    expect(measures.getByRole('button', { name: 'Chi phí' })).toHaveAttribute('aria-pressed', 'true');

    const ranking = within(screen.getByRole('group', { name: 'Xếp hạng theo' }));
    await userEvent.click(ranking.getByRole('button', { name: 'Tiền hàng' }));
    expect(ranking.getByRole('button', { name: 'Tiền hàng' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says in the greeting how much work waits', async () => {
    stubAdminApi(ownerWork);
    openAdmin('/dashboard');
    // To confirm 3, to handle 1, open refunds 1, alerts 5.
    expect(await screen.findByText('10 việc')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName(/^Chào buổi /);
  });

  it('shows which period it is, also after a click and at an address of its own', async () => {
    stubAdminApi(ownerWork);
    openAdmin('/dashboard');
    const user = userEvent.setup();
    const openPeriods = async () => {
      await user.click(await screen.findByRole('button', { name: /^Khoảng thời gian: / }));
      return within(await screen.findByRole('group', { name: 'Khoảng thời gian' }));
    };
    const periods = await openPeriods();
    expect(periods.getAllByRole('button', { pressed: true }).map(({ textContent }) => textContent)).toContain(
      'Tháng này',
    );
    await user.click(periods.getByRole('button', { name: 'Hôm qua' }));
    expect(await screen.findByRole('button', { name: /^Khoảng thời gian: Hôm qua, / })).toBeInTheDocument();
    const after = await openPeriods();
    expect(after.getByRole('button', { name: 'Hôm qua' })).toHaveAttribute('aria-pressed', 'true');
    expect(after.getByRole('button', { name: 'Tháng này' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('answers a click at once, and says that the figures are on their way', async () => {
    let answer = (): void => undefined;
    const slow = new Promise<void>((resolve) => {
      answer = resolve;
    });
    stubAdminApi(ownerWork);
    const reply = globalThis.fetch;
    vi.stubGlobal('fetch', async (request: Request) => {
      if (request.url.includes('reports/business') && !request.url.includes('from=2026-12-01')) await slow;
      return reply(request);
    });
    openAdmin('/dashboard?from=2026-12-01&to=2026-12-24');
    const period = await screen.findByRole('button', { name: /^Khoảng thời gian: / });
    const area = screen.getByRole('region', { name: 'Tổng quan nhanh' }).closest('[data-pending]');
    expect(area).toHaveAttribute('aria-busy', 'false');

    await userEvent.click(period);
    await userEvent.click(await screen.findByRole('button', { name: 'Hôm qua' }));
    await waitFor(() => {
      expect(period).toHaveAccessibleName(/^Khoảng thời gian: Hôm qua, /);
    });
    expect(period).toHaveFocus();
    expect(area).toHaveAttribute('aria-busy', 'true');
    answer();
    await waitFor(() => {
      expect(area).toHaveAttribute('aria-busy', 'false');
    });
  });

  it('asks for the chosen days, and refuses a period that ends before it starts', async () => {
    const calls = stubAdminApi(ownerWork);
    const { address } = openAdmin('/dashboard?from=2026-12-01&to=2026-12-24');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Khoảng thời gian: Tùy chọn, 01/12 – 24/12/2026' }),
    );
    const from = await screen.findByLabelText('Từ ngày');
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

  it('takes two clicks on the calendar, in any order, for a period of its own', async () => {
    stubAdminApi(ownerWork);
    const { address } = openAdmin('/dashboard?from=2026-12-01&to=2026-12-24');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Khoảng thời gian: / }));
    await user.click(await screen.findByRole('button', { name: /20 tháng 12, 2026/ }));
    expect(screen.getByText('Chọn ngày cuối')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /28 tháng 11, 2026/ }));
    expect(screen.getByText('23 ngày')).toBeInTheDocument();
    expect(address()).toBe('/dashboard?from=2026-12-01&to=2026-12-24');
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
    await waitFor(() => {
      expect(address()).toBe('/dashboard?from=2026-11-28&to=2026-12-20');
    });
    expect(screen.queryByRole('button', { name: 'Áp dụng' })).not.toBeInTheDocument();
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

    const product = await screen.findByRole('link', { name: 'HG Aerial' });
    expect(product).toHaveAttribute('href', '/products/3');
    expect(product).toHaveClass('max-sm:min-h-11');
    expect(screen.getByText('Chưa có khách mua hàng bằng tài khoản.')).toBeInTheDocument();
    const spanSelect = screen.getByRole('combobox', { name: 'Khoảng thời gian' });
    expect(spanSelect.parentElement).toHaveClass('flex-col', 'sm:flex-row');
    await userEvent.click(spanSelect);
    await userEvent.click(await screen.findByRole('option', { name: '24 tháng gần đây' }));
    await waitFor(() => {
      expect(address()).toBe('/analytics?tab=months&months=24');
    });
    const spans = calls.filter(({ call }) => call === 'GET reports/monthly').map(({ search }) => search);
    expect(spans).toEqual(['?months=12', '?months=24']);
  });

  const reports = {
    ...answers,
    'GET reports/placed-orders': () => ({ body: placedOrders }),
    'GET reports/products': () => ({ body: productStatistics }),
    'GET reports/customers': () => ({ body: customerStatistics }),
  };
  const PERIOD = 'from=2026-12-01&to=2026-12-24';

  it('opens on the whole shop, with the warnings first', async () => {
    stubAdminApi(reports);
    openAdmin(`/analytics?${PERIOD}`);

    const insights = within(await screen.findByRole('list', { name: 'Điểm nhanh' })).getAllByRole('listitem');
    expect(insights.map((insight) => insight.firstElementChild?.textContent)).toEqual([
      '1 khách bỏ dở thanh toán',
      '1 mẫu hết hàng vẫn được hỏi',
      '2 mẫu tồn lâu',
      'Tỉ lệ hủy 25%',
    ]);
    expect(screen.getAllByRole('tab').map(({ textContent }) => textContent)).toEqual([
      ...['Tổng quan', 'Doanh thu', 'Sản phẩm', 'Khách hàng', 'Khuyến mãi', 'Vận hành', 'Nhiều tháng'],
    ]);
    expect(screen.getByText('Lãi gộp ước tính').closest('li')).toHaveTextContent(/0\s₫/);
    // One figure leads on a card of its own, and the others stand beside it, one below the other on a phone.
    const cardOf = (label: string) =>
      screen
        .getAllByText(label)
        .find((node) => node.closest('article') !== null)
        ?.closest('article');
    expect(cardOf('Tiền hàng đã đặt')).toHaveTextContent('Đơn đã giao');
    const figuresGrid = cardOf('Đơn đặt')?.parentElement?.parentElement;
    expect(figuresGrid).toHaveClass('grid-cols-1', 'sm:grid-cols-2');
    expect(figuresGrid).not.toHaveClass('grid-cols-2');
    const hours = screen.getByRole('region', { name: 'Bản đồ giờ đặt đơn' });
    const sunday = within(within(hours).getByRole('row', { name: /^Chủ nhật/ })).getAllByRole('cell');
    expect(sunday.map((cell) => cell.textContent)).toEqual(
      Array.from({ length: 24 }, (_, hour) => (hour === 21 ? '3' : '0')),
    );
    expect(screen.getByRole('link', { name: 'Xem từng khách' })).toHaveAttribute(
      'href',
      `/analytics?${PERIOD}&tab=customers`,
    );
  });

  it('keeps the days on another tab, and asks only for what it shows', async () => {
    const calls = stubAdminApi(reports);
    const { address } = openAdmin(`/analytics?tab=sales&${PERIOD}`);

    const days = await screen.findByRole('region', { name: 'Số liệu từng ngày' });
    expect(within(days).getByRole('row', { name: /^01\/12\/2026 .*15\.050\.000/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Lượt ghé' }));
    expect(screen.getByRole('heading', { name: 'Lượt ghé theo ngày' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Sản phẩm' }));

    const wanted = await screen.findByRole('region', { name: 'Hết hàng, khách vẫn quan tâm' });
    expect(within(wanted).getByRole('row', { name: /^Zaku II 7 2 1 4$/ })).toBeInTheDocument();
    expect(address()).toBe(`/analytics?tab=products&${PERIOD}`);
    const asked = calls.filter(({ call }) => call.startsWith('GET reports')).map(({ call, search }) => call + search);
    expect(asked).toEqual([`GET reports/placed-orders?${PERIOD}`, `GET reports/products?${PERIOD}`]);
  });

  it('moves the mark to the pressed tab at once, and the figures follow when they are there', async () => {
    let answer = (): void => undefined;
    const slow = new Promise<void>((resolve) => {
      answer = resolve;
    });
    stubAdminApi(reports);
    const reply = globalThis.fetch;
    vi.stubGlobal('fetch', async (request: Request) => {
      if (request.url.includes('reports/products')) await slow;
      return reply(request);
    });
    openAdmin(`/analytics?tab=sales&${PERIOD}`);
    const products = await screen.findByRole('tab', { name: 'Sản phẩm' });
    await userEvent.click(products);
    expect(products).toHaveAttribute('data-marked', 'true');
    expect(products).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('region', { name: 'Số liệu từng ngày' })).toBeInTheDocument();
    answer();
    await waitFor(() => {
      expect(products).toHaveAttribute('aria-selected', 'true');
    });
    expect(screen.queryByRole('region', { name: 'Số liệu từng ngày' })).not.toBeInTheDocument();
  });

  it('compares the orders with a discount to the others', async () => {
    stubAdminApi(reports);
    openAdmin(`/analytics?tab=promotions&${PERIOD}`);

    expect(
      await screen.findByRole('row', { name: /^Trả đủ giá 2 14\.000\.000\s₫ 7\.000\.000\s₫ 1,5$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Mã riêng của thành viên')).toBeInTheDocument();
  });

  it('says how the orders were handled', async () => {
    stubAdminApi(reports);
    openAdmin(`/analytics?tab=operations&${PERIOD}`);

    expect(await screen.findByText('Khách đổi ý, không muốn mua nữa')).toBeInTheDocument();
    expect(screen.getByText('sazabi')).toBeInTheDocument();
    expect(screen.getByText('2,5')).toBeInTheDocument();
  });

  it('finds the customers of a segment', async () => {
    stubAdminApi(reports);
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

  it('clamps the customer directory page when returning to a smaller segment', async () => {
    const manyCustomers = [
      ...Array.from({ length: 24 }, (_, index) =>
        customerOf({ userId: index + 10, name: `Khách mới ${index + 1}`, segment: 'new' }),
      ),
      customerOf({ userId: 2, name: 'Nguyễn Đức Ân', segment: 'at_risk' }),
    ];
    stubAdminApi({
      ...reports,
      'GET reports/customers': () => ({ body: { ...customerStatistics, customers: manyCustomers } }),
    });
    const { goBack } = openAdmin('/analytics?tab=customers&group=at_risk');

    const table = await screen.findByRole('region', { name: 'Danh sách khách hàng' });
    expect(table).toHaveTextContent('Nguyễn Đức Ân');
    await userEvent.click(screen.getByRole('button', { name: 'Tất cả (25)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Trang 2' }));
    expect(table).toHaveTextContent('Khách mới 21');

    await act(goBack);
    await waitFor(() => {
      expect(table).toHaveTextContent('Nguyễn Đức Ân');
    });
    expect(table).not.toHaveTextContent('Không có khách nào.');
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

describe('what the customers are', () => {
  const read = readCustomers([
    customerOf({ joinedAt: '2026-12-01T03:00:00.000Z', firstOrderAt: '2026-12-05T03:00:00.000Z' }),
    customerOf({
      ...{ userId: 2, segment: 'lapsed', orders: 3, spentVnd: 6_000_000, periodOrders: 0, cartAdds: 2 },
      ...{ joinedAt: '2026-01-01T03:00:00.000Z', pointsAvailable: 90 },
      ...{ firstOrderAt: '2026-01-03T03:00:00.000Z', lastOrderAt: '2026-01-23T03:00:00.000Z' },
    }),
    customerOf({
      ...{ userId: 3, segment: 'browsing', orders: 0, spentVnd: 0, periodOrders: 0, pointsAvailable: 0 },
      ...{ firstOrderAt: null, lastOrderAt: null, firstSource: null, province: null, gender: 'F' },
    }),
  ]);

  it('is worked out from their own list', () => {
    expect(read).toMatchObject({ spentPerBuyerVnd: 3_500_000, ordersPerBuyer: 2, daysBetweenOrders: 10 });
    expect(read.daysToFirstOrder).toBe(3);
    expect(read.interested.map(({ userId }) => userId)).toEqual([2, 3]);
    expect(read.slipping.map(({ userId }) => userId)).toEqual([2]);
    expect(read.mostPoints.map(({ userId }) => userId)).toEqual([2, 1]);
  });

  it('leaves out the groups with nobody in them', () => {
    expect(read.spentBands.map(({ label, count }) => [label, count])).toEqual([
      ['1 đến 3 triệu', 1],
      ['5 đến 10 triệu', 1],
    ]);
    expect(read.orderCounts.map(({ label }) => label)).toEqual(['1 đơn', '3 đơn']);
    expect(read.genders.map(({ label, count }) => [label, count])).toEqual([
      ['Chưa khai báo', 2],
      ['Nữ', 1],
    ]);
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
