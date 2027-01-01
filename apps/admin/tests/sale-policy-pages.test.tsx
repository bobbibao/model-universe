import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { POLICIES, typedOf, valueOf } from '../src/features/policies/utils/policy-terms';
import { briefOf, stateOf } from '../src/features/sales/utils/sale';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { campaignOf, candidateOf, policyOf } from './price-fixtures';
import { openAdmin } from './render-admin';

const me = { 'GET me': () => ({ body: signedIn('ADMIN') }) };

describe('sales', () => {
  const WEEKLY = { enabled: false, minAgeDays: 60, productLimit: 12, maxPercent: 25 };
  const shop = {
    ...me,
    'GET sales': () => ({ body: { campaigns: [campaignOf()], weeklyRule: WEEKLY, shopUrl: 'https://shop.example' } }),
    'GET sales/candidates': () => ({
      body: [
        candidateOf(),
        candidateOf({ productId: 4, name: 'Kìm cắt nhựa', sku: 'TOOL', scale: null, ageDays: 90, maximumPercent: 11 }),
        candidateOf({ productId: 5, name: 'Chưa rõ giá vốn', sku: 'NEW', maximumPercent: 0 }),
      ],
    }),
  };
  const goods = () => screen.findByRole('list', { name: 'Sản phẩm có thể giảm giá' });

  it('starts a sale of the goods that can take it, once', async () => {
    let tries = 0;
    const calls = stubAdminApi({
      ...shop,
      'POST sales': () => {
        tries += 1;
        return tries === 1 ? refusal(409, 'SALE_BELOW_PROFIT_FLOOR') : { body: campaignOf() };
      },
    });
    openAdmin('/sales');
    await goods();
    await userEvent.click(screen.getByRole('button', { name: '12%' }));
    await userEvent.click(screen.getByRole('button', { name: 'Chọn 1 sản phẩm giảm được' }));
    await userEvent.type(screen.getByLabelText(/Tên sự kiện/), 'Cuối tuần');
    const start = screen.getByRole('button', { name: 'Lên lịch sự kiện' });
    await userEvent.click(start);
    expect(await screen.findByText(/không còn đủ lợi nhuận ở mức giảm này/)).toBeInTheDocument();
    await userEvent.click(start);
    expect(await screen.findByText(/Đã lưu sự kiện/)).toBeInTheDocument();

    const sent = calls.filter(({ call }) => call === 'POST sales').map(({ body }) => body as Record<string, unknown>);
    expect(sent[0]).toMatchObject({ title: 'Cuối tuần', percent: 12, productIds: [3] });
    expect(sent[1]?.requestKey).toBe(sent[0]?.requestKey);
  });

  it('does not send goods that cannot take the discount', async () => {
    const calls = stubAdminApi(shop);
    openAdmin('/sales');
    const list = await goods();
    expect(within(list).getByRole('checkbox', { name: 'Chưa rõ giá vốn' })).toBeDisabled();
    await userEvent.click(within(list).getByRole('checkbox', { name: 'Kìm cắt nhựa' }));
    await userEvent.click(screen.getByRole('button', { name: '15%' }));
    await userEvent.type(screen.getByLabelText(/Tên sự kiện/), 'Cuối tuần');
    await userEvent.click(screen.getByRole('button', { name: 'Lên lịch sự kiện' }));

    expect(screen.getByText('1 sản phẩm đã chọn không giảm được tới 15%.')).toBeInTheDocument();
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);
  });

  it('finds goods without the accents', async () => {
    stubAdminApi(shop);
    openAdmin('/sales');
    const list = await goods();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Tìm sản phẩm' }), 'kim cat');
    expect(
      within(list)
        .getAllByRole('checkbox')
        .map((box) => box.getAttribute('aria-label')),
    ).toEqual(['Kìm cắt nhựa']);
  });

  it('asks before it stops a sale and returns focus when cancelled', async () => {
    const calls = stubAdminApi({ ...shop, 'POST sales/5/cancel': () => ({ body: campaignOf() }) });
    openAdmin('/sales');
    const stopButton = await screen.findByRole('button', { name: 'Dừng Tuần lễ Gunpla' });
    await userEvent.click(stopButton);
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);
    await userEvent.click(await screen.findByRole('button', { name: 'Để chạy tiếp' }));
    await waitFor(() => {
      expect(stopButton).toHaveFocus();
    });
    await userEvent.click(stopButton);
    await userEvent.click(await screen.findByRole('button', { name: 'Dừng sự kiện' }));
    expect(await screen.findByText(/Đã dừng Tuần lễ Gunpla/)).toBeInTheDocument();
  });

  it('saves the weekly rule only within its limits', async () => {
    const calls = stubAdminApi({ ...shop, 'PUT sales/weekly-rule': () => ({ body: WEEKLY }) });
    openAdmin('/sales');
    const depth = await screen.findByLabelText(/Giảm tối đa \(%\)/);
    await userEvent.clear(depth);
    await userEvent.type(depth, '30');
    const save = screen.getByRole('button', { name: 'Lưu lịch hàng tuần' });
    await userEvent.click(save);
    expect(screen.getByText('Từ 11 đến 25.')).toBeInTheDocument();
    await userEvent.clear(depth);
    await userEvent.type(depth, '20');
    await userEvent.click(screen.getByRole('switch', { name: 'Bật sale hàng tuần' }));
    await userEvent.click(save);
    expect(await screen.findByText('Đã lưu lịch sale hàng tuần.')).toBeInTheDocument();
    expect(calls.find(({ call }) => call.startsWith('PUT'))?.body).toEqual({
      ...WEEKLY,
      enabled: true,
      maxPercent: 20,
    });
  });

  it('knows where a sale stands, and describes it for a post', () => {
    const sale = campaignOf({ endsAt: '2026-12-27T03:00:00.000Z' });
    const at = (time: string) => stateOf(sale, Date.parse(time));
    expect(at('2026-12-19T00:00:00Z')).toBe('upcoming');
    expect(at('2026-12-20T03:00:00Z')).toBe('running');
    expect(at('2026-12-27T03:00:00Z')).toBe('ended');
    expect(stateOf({ ...sale, revokedAt: '2026-12-21T00:00:00.000Z' })).toBe('stopped');
    expect(briefOf(sale, 'https://shop.example')).toMatch(/HG-AERIAL: giảm 12%, còn 440\.000[^]*\/vi\/su-kien\/5/);
  });
});

describe('policies', () => {
  it('approves the next version of the voucher rules', async () => {
    const calls = stubAdminApi({
      ...me,
      'GET policies': () => ({ body: { items: [policyOf()], page: 1, perPage: 100, total: 1 } }),
      'POST policies/voucher/approval': () => ({ status: 201, body: policyOf({ version: 3 }) }),
    });
    openAdmin('/commerce/policies?name=voucher');
    const kept = await screen.findByLabelText(/Giữ lại khi dùng riêng mã/);
    expect(kept).toHaveValue('82,5');
    const approve = screen.getByRole('button', { name: 'Duyệt chính sách' });
    await userEvent.clear(kept);
    await userEvent.type(kept, '79');
    await userEvent.type(screen.getByLabelText(/Lý do duyệt/), 'Siết lại');
    await userEvent.click(approve);
    expect(calls.some(({ call }) => isWrite(call))).toBe(false);

    await userEvent.clear(kept);
    await userEvent.type(kept, '85');
    await userEvent.type(screen.getByLabelText(/Giá thu quy chuẩn/), 'PG-01 = 5400000');
    await userEvent.click(screen.getByRole('checkbox', { name: /Tôi duyệt đúng/ }));
    await userEvent.click(approve);
    expect(await screen.findByText('Đã duyệt chính sách ngưỡng lợi nhuận của mã ưu đãi.')).toBeInTheDocument();
    expect(calls.find(({ call }) => isWrite(call))?.body).toEqual({
      ...{ expectedVersion: 2, reason: 'Siết lại', isConfirmed: true },
      settings: { ...policyOf().settings, keepPlainBps: 8500, buybackBySkuVnd: { 'PG-01': 5_400_000 } },
    });
  });

  it('names what is in force while nothing is approved, and shows the refusal', async () => {
    stubAdminApi({
      ...me,
      'GET policies': () => ({ body: { items: [], page: 1, perPage: 1, total: 0 } }),
      'POST policies/pawn/approval': () => refusal(403, 'COMPLIANCE_SCOPE_REQUIRED'),
    });
    const { address } = openAdmin('/commerce/policies');
    const nav = await screen.findByRole('navigation', { name: 'Chính sách' });
    expect(within(nav).getByRole('link', { name: /mã ưu đãi.*Mặc định/ })).toBeInTheDocument();
    await userEvent.click(within(nav).getByRole('link', { name: /Cầm cố mô hình.*Chưa duyệt/ }));
    expect(await screen.findByLabelText(/Căn cứ pháp lý/)).toBeInTheDocument();
    expect(address()).toBe('/commerce/policies?name=pawn');
    await userEvent.type(screen.getByLabelText(/Lý do duyệt/), 'Theo chủ cửa hàng');
    await userEvent.click(screen.getByRole('checkbox', { name: /Tôi duyệt đúng/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Duyệt chính sách' }));
    expect(await screen.findByText('Việc này cần quyền pháp chế do chủ cửa hàng cấp.')).toBeInTheDocument();
  });

  it.each([
    ['percent', '80', 8000],
    ['percent', '82,5', 8250],
    ['percent', '79,99', null],
    ['percent', '100,01', null],
    ['percent', 'nhiều', null],
  ] as const)('reads a %s of "%s"', (kind, typed, value) => {
    expect(valueOf({ key: 'k', label: '', kind, min: 8000, max: 10_000 }, typed)).toBe(value);
  });

  it('starts from values it accepts itself', () => {
    const wrong = Object.values(POLICIES).flatMap(({ terms, start }) =>
      start ? terms.filter((term) => valueOf(term, typedOf(term, start[term.key])) === null) : [],
    );
    expect(wrong).toEqual([]);
  });
});
