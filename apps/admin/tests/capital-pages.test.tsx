import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  allocationOf,
  capitalEntry,
  capitalSummary,
  payoutOf,
  periodOf,
  profitWeek,
  weekDetail,
} from './capital-fixtures';
import { summaryRows } from '../src/features/capital/utils/summary-file';
import { destinationsOf } from '../src/features/shell/utils/navigation';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';
import { costType, reportOf, summaryOf } from './report-fixtures';

const PERIOD = 'from=2026-12-01&to=2026-12-24';
const owner = { 'GET me': () => ({ body: signedIn('ADMIN', true) }) };
const books = {
  ...owner,
  'GET policies': () => ({ body: { items: [] } }),
  'GET finance/summary': () => ({ body: capitalSummary() }),
  'GET reports/business': () => ({ body: reportOf() }),
  'GET finance/capital': () => ({
    body: { items: [capitalEntry()], total: 1, page: 1, perPage: 20, hasOpening: false },
  }),
  'GET finance/profit-weeks': () => ({ body: [profitWeek()] }),
};
const WEEK = 'finance/profit-weeks/2026-12-14';
const WEEK_PAGE = '/finance/capital/weeks/2026-12-14';

describe('capital and profit', () => {
  it('is a page of the owner only', async () => {
    const admin = { role: 'ADMIN', isOwner: false, scopes: ['finance'] } as const;
    expect(destinationsOf(admin).map(({ path }) => path)).not.toContain('/finance/capital');
    expect(destinationsOf({ ...admin, isOwner: true }).map(({ path }) => path)).toContain('/finance/capital');

    stubAdminApi({ ...books, 'GET me': () => ({ body: signedIn('ADMIN') }) });
    const { address } = openAdmin(`/finance/capital?${PERIOD}`);
    await waitFor(() => {
      expect(address()).toBe('/dashboard');
    });
    expect(screen.queryByText('Vốn góp ròng')).not.toBeInTheDocument();
  });

  it('shows capital, spending, revenue and profit apart, and leads to the entries behind an amount', async () => {
    stubAdminApi(books);
    openAdmin(`/finance/capital?${PERIOD}`);
    const spending = await screen.findByRole('region', { name: 'Tiền đã chi trong kỳ' });
    expect(within(spending).getByText(/47\.000\.000/)).toBeInTheDocument();
    expect(within(spending).getByRole('link', { name: 'Xem các khoản của Nhập hàng' })).toHaveAttribute(
      'href',
      expect.stringContaining(`/finance?${PERIOD}&group=PURCHASE`),
    );
    const capital = screen.getByRole('region', { name: 'Vốn của bạn' });
    expect(within(capital).getByText(/122\.000\.000/)).toBeInTheDocument();
    expect(screen.getByText('Chênh lệch thu chi').parentElement).toHaveTextContent(/-29\.400\.000/);
    expect(screen.getByText('Còn 1 tuần chưa chốt')).toBeInTheDocument();
    expect(screen.getByText('Doanh thu thuần')).toBeInTheDocument();
    expect(screen.queryByText('Cơ cấu doanh thu thuần')).not.toBeInTheDocument();
  });

  it('only changes the cost method after confirmation and reads the approved version back', async () => {
    const items: object[] = [];
    const calls = stubAdminApi({
      ...books,
      'GET policies': () => ({ body: { items } }),
      'POST policies/stock-cost/approval': () => {
        const saved = { version: 1, settings: { method: 'FIFO' }, createdAt: '2026-12-12T10:00:00Z' };
        items.push(saved);
        return { status: 201, body: saved };
      },
    });
    openAdmin(`/finance/capital?${PERIOD}`);
    const edit = await screen.findByRole('button', { name: 'Đổi phương pháp' });
    expect(screen.getByText(/HIFO · Giá vốn cao nhất/)).toBeInTheDocument();
    await userEvent.click(edit);
    await userEvent.click(screen.getByRole('button', { name: 'Giữ HIFO' }));
    expect(calls.filter(({ call }) => isWrite(call))).toHaveLength(0);
    await userEvent.click(edit);
    await userEvent.click(screen.getByRole('button', { name: 'Áp dụng FIFO' }));
    expect(await screen.findByText(/FIFO · Nhập trước/)).toBeInTheDocument();
    expect(calls.filter(({ call }) => isWrite(call))).toMatchObject([
      {
        call: 'POST policies/stock-cost/approval',
        body: { settings: { method: 'FIFO' }, expectedVersion: 0, isConfirmed: true },
      },
    ]);
    expect(calls.find(({ call }) => call === 'GET policies')?.search).toContain('name=stock-cost');
  });

  it('keeps the active method when another approval got there first', async () => {
    stubAdminApi({
      ...books,
      'GET policies': () => ({
        body: { items: [{ version: 2, settings: { method: 'HIFO' }, createdAt: '2026-12-10T00:00:00Z' }] },
      }),
      'POST policies/stock-cost/approval': () => refusal(409, 'POLICY_CHANGED'),
    });
    openAdmin(`/finance/capital?${PERIOD}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Đổi phương pháp' }));
    await userEvent.click(screen.getByRole('button', { name: 'Áp dụng FIFO' }));
    expect(await screen.findByText(/Chính sách vừa được duyệt/)).toBeInTheDocument();
    expect(screen.getByText(/HIFO · Giá vốn cao nhất/)).toBeInTheDocument();
  });

  it('shows the shares of revenue only for a known, non-negative result', async () => {
    const current = summaryOf({
      cogsVnd: 2_400_000,
      profitVnd: 600_000,
      quality: { ...summaryOf().quality, missingCostUnits: 0, unreviewedOrders: 0 },
    });
    stubAdminApi({ ...books, 'GET reports/business': () => ({ body: reportOf({ current }) }) });
    openAdmin(`/finance/capital?${PERIOD}`);
    expect(await screen.findByText(/Lợi nhuận 18,2%/)).toBeInTheDocument();
    expect(screen.getByText('Lợi nhuận gộp').parentElement).toHaveTextContent(/900\.000/);
  });

  it('changes the table between weeks and months', async () => {
    const calls = stubAdminApi(books);
    const { address } = openAdmin(`/finance/capital?${PERIOD}`);
    await userEvent.click(await screen.findByRole('combobox', { name: 'Chia bảng theo' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Theo tháng' }));
    await waitFor(() => {
      expect(address()).toBe(`/finance/capital?${PERIOD}&unit=month`);
    });
    expect(calls.some(({ call, search }) => call === 'GET finance/summary' && search.includes('groupBy=month'))).toBe(
      true,
    );
  });

  it('leaves the profit of a period nobody closed empty in the file, never 0', () => {
    const rows = summaryRows(capitalSummary({ periods: [periodOf({ netProfitVnd: null })] }));
    const column = (rows[0] ?? []).indexOf('Lợi nhuận các tuần đã chốt');
    expect(rows[1]?.[column]).toBeNull();
    expect(rows.every((row) => row.length === rows[0]?.length)).toBe(true);
  });

  it('records an expense from the same page', async () => {
    const calls = stubAdminApi({
      ...books,
      'GET finance/cost-types': () => ({
        body: [costType({ category: 'PURCHASE', basis: 'ACTUAL', name: 'Mua kit' })],
      }),
      'POST finance/expenses': () => ({ body: { id: 1, amountVnd: 8_000 } }),
    });
    openAdmin(`/finance/capital?${PERIOD}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Ghi khoản chi' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('combobox', { name: /Loại chi phí/ }));
    await userEvent.click(await screen.findByRole('option', { name: /Mua kit/ }));
    expect(within(dialog).getByText('Tính là tiền ra, không trừ vào lợi nhuận.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('combobox', { name: /Cách trả tiền/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Chuyển khoản' }));
    await userEvent.type(within(dialog).getByLabelText(/Mã giao dịch ngân hàng/), 'FT2612');
    await userEvent.type(within(dialog).getByLabelText(/Mã hóa đơn/), 'PN-07');
    await userEvent.type(within(dialog).getByLabelText(/Chứng từ hoặc nội dung/), 'Đợt 1');
    const save = within(dialog).getByRole('button', { name: 'Ghi nhận chi phí' });
    await userEvent.click(save);
    expect(within(dialog).getByText(/Mã cần 8 đến 128/)).toBeInTheDocument();
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);

    await userEvent.type(within(dialog).getByLabelText(/Mã giao dịch ngân hàng/), '1234');
    await userEvent.click(save);
    expect(await screen.findByText(/Đã ghi nhận chi phí/)).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toMatchObject({
      ...{ paymentMethod: 'BANK_TRANSFER', bankReference: 'FT26121234', documentCode: 'PN-07' },
    });
  });
});

describe('the capital book', () => {
  it('records what the owner puts in, once', async () => {
    const calls = stubAdminApi({ ...books, 'POST finance/capital': () => ({ body: capitalEntry() }) });
    openAdmin(`/finance/capital?tab=book&${PERIOD}`);
    expect(await screen.findByText(/Chưa có vốn ban đầu/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Nhập vốn' }));
    const dialog = await screen.findByRole('dialog');
    const save = within(dialog).getByRole('button', { name: 'Xác nhận vào sổ' });
    await userEvent.click(save);
    expect(within(dialog).getByText('Nhập số tiền lớn hơn 0.')).toBeInTheDocument();
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);

    await userEvent.type(within(dialog).getByLabelText(/Số tiền/), '20000000');
    await userEvent.type(within(dialog).getByLabelText(/Nội dung/), 'Góp tháng 12');
    await userEvent.click(save);
    expect(await screen.findByText(/Đã ghi góp thêm 20\.000\.000/)).toBeInTheDocument();
    const sent = calls.find(({ call }) => isWrite(call));
    expect(sent?.body).toMatchObject({ kind: 'ADD', amountVnd: 20_000_000, paymentMethod: 'BANK_TRANSFER' });
    expect(sent?.requestKey).toMatch(/^[\da-f-]{36}$/);
  });

  it('takes an entry back with a reason', async () => {
    const calls = stubAdminApi({ ...books, 'POST finance/capital/4/reverse': () => ({ body: capitalEntry() }) });
    openAdmin(`/finance/capital?tab=book&${PERIOD}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Đảo khoản vốn #4' }));
    await userEvent.type(await screen.findByLabelText(/Lý do/), 'Nhập nhầm');
    await userEvent.click(screen.getByRole('button', { name: 'Đảo khoản này' }));
    expect(await screen.findByText('Đã đảo khoản vốn #4.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({ note: 'Nhập nhầm' });
  });
});

describe('the profit of a week', () => {
  it('closes with the profit of the books', async () => {
    const open = weekDetail({ result: null, results: [], eligibleVnd: null });
    const calls = stubAdminApi({
      ...owner,
      [`GET ${WEEK}`]: () => ({ body: open }),
      [`POST ${WEEK}/close`]: () => refusal(409, 'PROFIT_CHANGED'),
    });
    openAdmin(WEEK_PAGE);
    await userEvent.type(await screen.findByLabelText(/Căn cứ/), 'Đã đối soát');
    await userEvent.click(screen.getByRole('button', { name: 'Chốt lợi nhuận tuần' }));
    expect(await screen.findByText(/Lợi nhuận vừa thay đổi/)).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({
      ...{ expectedVersion: 0, note: 'Đã đối soát', source: 'REPORT', expectedProfitVnd: 10_000_000 },
    });
  });

  it('asks for the amount when the books cannot know it, and takes a loss', async () => {
    const { report } = weekDetail();
    const unknown = weekDetail({
      ...{ result: null, results: [], eligibleVnd: null },
      report: { ...report, cogsVnd: null, profitVnd: null, quality: { ...report.quality, missingCostUnits: 2 } },
    });
    const calls = stubAdminApi({
      ...owner,
      [`GET ${WEEK}`]: () => ({ body: unknown }),
      [`POST ${WEEK}/close`]: () => ({ body: profitWeek() }),
    });
    openAdmin(WEEK_PAGE);
    expect(await screen.findByText(/2 sản phẩm thiếu giá vốn/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Căn cứ/), 'Tính tay');
    const save = screen.getByRole('button', { name: 'Chốt lợi nhuận tuần' });
    await userEvent.click(save);
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);
    await userEvent.click(screen.getByRole('combobox', { name: /Kết quả/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Lỗ' }));
    await userEvent.type(screen.getByLabelText(/Lợi nhuận hoặc khoản lỗ/), '1200000');
    await userEvent.click(save);
    await waitFor(() => {
      expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({
        ...{ expectedVersion: 0, note: 'Tính tay', source: 'MANUAL', netProfitVnd: -1_200_000 },
      });
    });
  });

  it('gives the owner what is left of 100%', async () => {
    const calls = stubAdminApi({
      ...owner,
      [`GET ${WEEK}`]: () => ({ body: weekDetail() }),
      [`POST ${WEEK}/allocate`]: () => ({ body: allocationOf() }),
    });
    openAdmin(WEEK_PAGE);
    await userEvent.type(await screen.findByLabelText(/Giữ lại kinh doanh/), '70');
    expect(screen.getByText(/Chia cho chủ \(30%\)/)).toHaveTextContent(/3\.000\.000/);
    await userEvent.type(screen.getByLabelText(/Ghi chú/), 'Chia 70/30');
    await userEvent.click(screen.getByRole('button', { name: 'Chia lợi nhuận' }));
    expect(await screen.findByText('Đã chia lợi nhuận tuần.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({
      ...{ reinvestBps: 7_000, withdrawBps: 3_000, expectedEligibleVnd: 10_000_000, note: 'Chia 70/30' },
    });
  });

  it('divides nothing after a loss', async () => {
    stubAdminApi({ ...owner, [`GET ${WEEK}`]: () => ({ body: weekDetail({ eligibleVnd: 0 }) }) });
    openAdmin(WEEK_PAGE);
    expect(await screen.findByText(/không có lợi nhuận để chia/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chia lợi nhuận' })).not.toBeInTheDocument();
  });

  it('pays no more than the shop has', async () => {
    const paid = weekDetail({ allocation: allocationOf(), eligibleVnd: null });
    const calls = stubAdminApi({
      ...owner,
      [`GET ${WEEK}`]: () => ({ body: paid }),
      'POST finance/profit-allocations/3/payouts': () => ({ body: allocationOf() }),
    });
    openAdmin(WEEK_PAGE);
    const fund = await screen.findByLabelText(/Tiền cửa hàng đang có/);
    await userEvent.type(fund, '2000000');
    await userEvent.type(screen.getByLabelText(/Nội dung/), 'Rút lần 1');
    const save = screen.getByRole('button', { name: 'Ghi đã rút lợi nhuận' });
    await userEvent.click(save);
    expect(screen.getByText('Tiền hiện có không đủ để rút khoản này.')).toBeInTheDocument();
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);

    await userEvent.type(fund, '0');
    await userEvent.click(save);
    expect(await screen.findByText(/Đã ghi rút lợi nhuận 3\.000\.000/)).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toMatchObject({
      ...{ amountVnd: 3_000_000, fundBalanceVnd: 20_000_000, note: 'Rút lần 1' },
    });
  });

  it('takes a payment back, and the division only when nothing is paid', async () => {
    const allocation = allocationOf({ paidVnd: 1_000_000, pendingVnd: 2_000_000, payouts: [payoutOf()] });
    const calls = stubAdminApi({
      ...owner,
      [`GET ${WEEK}`]: () => ({ body: weekDetail({ allocation, eligibleVnd: null }) }),
      'POST finance/profit-allocations/3/payouts/9/reverse': () => ({ body: allocationOf() }),
    });
    openAdmin(WEEK_PAGE);
    await userEvent.click(await screen.findByRole('button', { name: 'Đảo khoản rút #9' }));
    expect(screen.queryByRole('button', { name: 'Hủy lần chia này' })).not.toBeInTheDocument();
    await userEvent.type(await screen.findByLabelText(/Lý do/), 'Chưa rút');
    await userEvent.click(screen.getByRole('button', { name: 'Đảo khoản rút' }));
    expect(await screen.findByText('Đã đảo khoản rút #9.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({ note: 'Chưa rút' });
  });
});
