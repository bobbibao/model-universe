import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import { SessionProvider } from '@/features/session/components/session-provider';
import { BuybackPage } from '@/features/trade-in/pages/buyback-page';
import { renderPage } from './render-page';
import { buybackOf, DECIDED_TRADE } from './trade-in-fixtures';
import { chooseFiles, fakeUploads } from './uploads';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const address = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock('@/i18n/navigation', () => ({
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

const LIST = 'GET /api/v1/buyback';
const SEND = 'POST /api/v1/buyback';
const REQUEST = 'GET /api/v1/buyback/5';
const ACTION = 'POST /api/v1/buyback/5/actions';
const MATCH = {
  ...{ modelFamilyId: 3, itemTypeKey: 'new', conditionNodeIds: [], labels: [], otherCondition: '', productId: 3 },
  ...{ salePriceVnd: 420_000, approvedAt: '2026-12-01T00:00:00.000Z', capturedAt: '2026-12-24T03:00:00.000Z' },
};
const CHOICES = {
  'GET /api/v1/model-families': {
    body: [{ id: 3, name: 'HG Aerial', brandName: 'Bandai', modelCode: 'HG-AERIAL', scale: '1/144', imageUrl: null }],
  },
  'GET /api/v1/model-families/3/combinations': {
    body: [{ productId: 4, itemType: 'preowned', conditionNodeIds: [2], sellingPriceVnd: 400_000 }],
  },
  'GET /api/v1/condition-nodes': {
    body: [
      { id: 1, parentId: null, selectable: false, nameVi: 'Khớp', nameEn: 'Joints' },
      { id: 2, parentId: 1, selectable: true, nameVi: 'Lỏng khớp', nameEn: 'Loose joints' },
    ].map((node, index) => ({
      ...{ ...node, key: String(node.id), description: null, isActive: true, itemTypes: ['preowned'] },
      ...{ selectionMode: 'multiple', sortOrder: index, version: 1 },
    })),
  },
  'GET /api/v1/products': {
    body: {
      items: [
        {
          ...{ id: 8, name: 'CD-08', brandName: 'Cangdao', imageUrl: '/uploads/b.webp', listPriceVnd: 900_000 },
          ...{ partnerId: null, itemType: 'new', conditionLabels: [] },
        },
      ],
    },
  },
  'POST /api/v1/condition-cases/match': (body: unknown) => {
    const isKnown = typeof body === 'object' && body !== null && !('otherCondition' in body) && 'modelFamilyId' in body;
    return { body: isKnown ? MATCH : { ...MATCH, productId: null, salePriceVnd: null, approvedAt: null } };
  },
};

const open = (
  service: 'sell' | 'trade',
  search: string,
  answers: Parameters<typeof fakeVisitorApi>[0],
  locale: 'vi' | 'en' = 'vi',
) => {
  address.search = search;
  const api = fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: ACCOUNT } }, [LIST]: { body: [] }, ...answers });
  renderPage(
    <SessionProvider>
      <BuybackPage locale={locale} service={service} faqTitle="Câu hỏi" questions={[]} />
      <ToastHost closeLabel="Đóng" />
    </SessionProvider>,
    locale,
  );
  return api;
};
const press = async (name: string | RegExp): Promise<void> => {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  fireEvent.click(button);
};
const pick = async (field: string, option: RegExp): Promise<void> => {
  fireEvent.focus(await screen.findByRole('combobox', { name: field }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};
const write = (field: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(field), { target: { value } });
};
const photoField = (): HTMLElement => screen.getByLabelText(/Thêm ảnh/);

beforeAll(() => {
  const Observer = class {
    observe = vi.fn();
    disconnect = vi.fn();
  };
  vi.stubGlobal('ResizeObserver', Observer);
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
const kept = { matchMedia: globalThis.matchMedia };
afterEach(() => {
  Object.assign(globalThis, kept);
  sessionStorage.clear();
});

describe('sending a unit', () => {
  it('tells a guest how the service works before signing in', async () => {
    open('trade', '', { 'GET /api/v1/auth/me': { body: { user: null } } });
    const link = await screen.findByRole('link', { name: 'Đăng nhập để gửi hoặc theo dõi mô hình' });
    expect(link).toHaveAttribute('href', '/auth/signin?redirect=/services/trade');
  });

  it('shows the difference of a trade, keeps a refused unit and sends it again with the same key', async () => {
    const keys: (string | null)[] = [];
    const answers = [refusal(409, 'TRADE_ITEM_UNAVAILABLE'), { status: 201, body: buybackOf({ id: 6 }) }];
    const { callsOf } = open('trade', '', { ...CHOICES, ...fakeUploads(), [SEND]: () => answers.shift() ?? {} });
    const answer = globalThis.fetch;
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback'))
        keys.push(target.headers.get('idempotency-key'));
      return answer(target, init);
    });
    await press('Tạo yêu cầu Trade');
    await pick('Chọn mô hình', /HG Aerial/);
    expect(await screen.findByText('Giá tham khảo · xác nhận sau kiểm hàng.')).toBeInTheDocument();
    await pick('Thêm món muốn nhận', /CD-08/);
    // 810,000 for a member, less what the shop pays for the unit.
    const total = screen.getByText('Bạn dự kiến bù thêm').parentElement;
    expect(total).toHaveTextContent('516.000 ₫');

    await press('Tiếp tục: thêm ảnh');
    await chooseFiles(photoField(), 3);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 1 mô hình');
    expect(await screen.findByText(/Chưa gửi được mô hình này/)).toBeInTheDocument();
    expect(await screen.findByText(/Món bạn muốn nhận không còn/)).toBeInTheDocument();
    await press('Gửi 1 mô hình');
    await waitFor(() => {
      expect(callsOf(LIST)).toHaveLength(3);
    });
    expect(callsOf(SEND)[1]).toMatchObject({
      ...{ modelFamilyId: 3, referenceCondition: 'new', itemTypeKey: 'new', conditionNodeIds: [] },
      ...{ evidenceIds: [40, 41, 42], declaredIssues: [], tradeProductId: 8, confirmations: true },
      asset: { name: 'HG Aerial', modelCode: 'HG-AERIAL', assemblyState: 'unassembled', defects: 'Không lỗi' },
    });
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
  });

  it('sends a unit the shop does not know with its description and no price', async () => {
    const { callsOf } = open('sell', '', {
      ...{ ...CHOICES, ...fakeUploads() },
      [SEND]: { status: 201, body: buybackOf({ status: 'need_more_evidence' }) },
    });
    await press('Gửi yêu cầu Thu mua');
    await press('Mẫu không có trong danh mục');
    write(/^Tên mô hình/, 'Kit lạ');
    fireEvent.click(screen.getByRole('radio', { name: '2hand' }));
    await press(/^Mô tả thêm/);
    write(/^Điều shop cần biết thêm/, 'Gãy tay trái');
    expect(await screen.findByText(/^Báo giá riêng · shop xác nhận/)).toBeInTheDocument();
    await press('Tiếp tục: thêm ảnh');
    await chooseFiles(photoField(), 3);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 1 mô hình');
    expect(await screen.findByText(/Shop cần thêm video trước khi báo giá/)).toBeInTheDocument();
    const [sent] = callsOf(SEND);
    expect(sent).toMatchObject({
      ...{ referenceCondition: 'preowned', otherCondition: 'Gãy tay trái' },
      declaredIssues: [{ type: 'other', quantity: 1, description: 'Gãy tay trái' }],
      asset: { name: 'Kit lạ', modelCode: 'Kit lạ', boxCondition: 'Đã mở, hộp đẹp', defects: 'Gãy tay trái' },
    });
    expect(sent).not.toHaveProperty('modelFamilyId');
  });

  it('says Pre-owned instead of 2hand in ConditionSelector and BasketSummary on English pages', async () => {
    open('sell', '', CHOICES, 'en');
    await press('New buyback request');
    await press('Model outside the catalog');
    write(/^Model name/, 'Custom Kit');
    const preownedRadio = screen.getByRole('radio', { name: 'Pre-owned' });
    fireEvent.click(preownedRadio);
    expect(preownedRadio).toHaveAttribute('aria-checked', 'true');
    const summary = within(screen.getByRole('complementary', { name: 'Your request' }));
    expect(summary.getByText(/Pre-owned/)).toBeInTheDocument();
    expect(screen.queryByText(/2hand/i)).toBeNull();
  });

  it('prices the conditions the shop sells already, and takes others from the tree', async () => {
    const { callsOf } = open('sell', '', CHOICES);
    await press('Gửi yêu cầu Thu mua');
    await pick('Chọn mô hình', /HG Aerial/);
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'End' });
    const known = await screen.findByRole('button', { name: /^Lỏng khớp/ });
    expect(known).toHaveTextContent('280.000 ₫');
    await press(/^Tình trạng/);
    await press(/^Khớp/);
    const group = screen.getByRole('group', { name: 'Khớp' });
    fireEvent.click(within(group).getByRole('button', { name: 'Lỏng khớp' }));
    expect(known).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(callsOf('POST /api/v1/condition-cases/match').at(-1)).toMatchObject({ conditionNodeIds: [2] });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ Lỏng khớp' }));
    expect(known).toHaveAttribute('aria-pressed', 'false');
  });

  it('searches with the keys, and says when nothing is found', async () => {
    const families = CHOICES['GET /api/v1/model-families'].body;
    const answers = [{ status: 500 }, { body: families }, { body: [] }];
    open('sell', '', { ...CHOICES, 'GET /api/v1/model-families': () => answers.shift() ?? {} });
    await press('Gửi yêu cầu Thu mua');
    const field = await screen.findByRole('combobox', { name: 'Chọn mô hình' });
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    await press('Thử lại');
    await screen.findByRole('option', { name: /HG Aerial/ });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByRole('option')).toBeNull();
    fireEvent.change(field, { target: { value: 'zzz' } });
    expect(await screen.findByText('Chưa tìm thấy mô hình phù hợp.')).toBeInTheDocument();
    await press(/Dùng tên “zzz”/);
    expect(screen.getByLabelText(/^Tên mô hình/)).toHaveValue('zzz');
  });

  it('restores only outstanding trade drafts and reuses the request key after a mid-submit 401', async () => {
    const keys: (string | null)[] = [];
    const products = {
      'GET /api/v1/products': {
        body: {
          items: [
            {
              ...{ id: 8, name: 'CD-08', brandName: 'Cangdao', imageUrl: '/uploads/b.webp', listPriceVnd: 900_000 },
              ...{ partnerId: null, itemType: 'new', conditionLabels: [] },
            },
            {
              ...{ id: 9, name: 'CD-09', brandName: 'Cangdao', imageUrl: '/uploads/c.webp', listPriceVnd: 950_000 },
              ...{ partnerId: null, itemType: 'new', conditionLabels: [] },
            },
          ],
        },
      },
    };
    const firstAnswers = [
      { status: 201, body: buybackOf({ id: 6, tradeProductId: 8 }) },
      { status: 401, body: { error: 'Expired', code: 'unauthorized' } },
    ];
    const firstRun = open('trade', '', {
      ...CHOICES,
      ...products,
      ...fakeUploads(),
      [SEND]: () => firstAnswers.shift() ?? {},
    });
    const firstFetch = globalThis.fetch;
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback'))
        keys.push(target.headers.get('idempotency-key'));
      return firstFetch(target, init);
    });

    await press('Tạo yêu cầu Trade');
    await pick('Chọn mô hình', /HG Aerial/);
    await press('Mẫu không có trong danh mục');
    write(/^Tên mô hình/, 'Kit lạ');
    await pick('Thêm món muốn nhận', /CD-08/);
    await pick('Thêm món muốn nhận', /CD-09/);
    await press('Tiếp tục: thêm ảnh');

    const uploadInputs = screen.getAllByLabelText(/Thêm ảnh/);
    await chooseFiles(uploadInputs[0]!, 3);
    await chooseFiles(uploadInputs[1]!, 3);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 2 mô hình');

    expect(await screen.findByRole('link', { name: 'Đăng nhập để gửi hoặc theo dõi mô hình' })).toBeInTheDocument();
    expect(firstRun.callsOf(SEND)).toHaveLength(2);
    expect(keys[1]).toMatch(/^[0-9a-f-]{36}$/);
    const storedJson = Array.from({ length: sessionStorage.length }, (_, i) =>
      sessionStorage.getItem(sessionStorage.key(i)!),
    ).join('\n');
    expect(storedJson).not.toContain('blob:');
    expect(storedJson).not.toContain('data:');
    expect(storedJson).toContain('Kit lạ');
    expect(storedJson).not.toContain('HG Aerial');

    // A different account in the same tab must not see the previous customer's draft.
    cleanup();
    open('trade', '', {
      ...CHOICES,
      ...products,
      'GET /api/v1/auth/me': { body: { user: { ...ACCOUNT, id: 99 } } },
    });
    expect(await screen.findByRole('button', { name: 'Tạo yêu cầu Trade' })).toBeInTheDocument();
    expect(screen.queryByText(/Kit lạ/)).toBeNull();

    // Returning as the original account restores only the unsent unit, its replacement product, and its request key.
    cleanup();
    const secondRun = open('trade', '', {
      ...CHOICES,
      ...products,
      [SEND]: { status: 201, body: buybackOf({ id: 7, tradeProductId: 9 }) },
    });
    const secondFetch = globalThis.fetch;
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback'))
        keys.push(target.headers.get('idempotency-key'));
      return secondFetch(target, init);
    });

    expect(await screen.findByRole('heading', { name: /1\. Kit lạ .* CD-09/ })).toBeInTheDocument();
    expect(screen.queryByText(/HG Aerial/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 1 mô hình');
    await waitFor(() => {
      expect(secondRun.callsOf(SEND)).toHaveLength(1);
    });
    expect(secondRun.callsOf(SEND)[0]).toMatchObject({
      asset: { name: 'Kit lạ' },
      evidenceIds: [43, 44, 45],
      tradeProductId: 9,
    });
    expect(keys[2]).toBe(keys[1]);
    await waitFor(() => {
      expect(sessionStorage.length).toBe(0);
    });
  });

  it('removes an accepted item from the stored draft before sending the next item so reloading does not resend it', async () => {
    const keys: (string | null)[] = [];
    const products = {
      'GET /api/v1/products': {
        body: {
          items: [
            {
              ...{ id: 8, name: 'CD-08', brandName: 'Cangdao', imageUrl: '/uploads/b.webp', listPriceVnd: 900_000 },
              ...{ partnerId: null, itemType: 'new', conditionLabels: [] },
            },
            {
              ...{ id: 9, name: 'CD-09', brandName: 'Cangdao', imageUrl: '/uploads/c.webp', listPriceVnd: 950_000 },
              ...{ partnerId: null, itemType: 'new', conditionLabels: [] },
            },
          ],
        },
      },
    };
    open('trade', '', {
      ...CHOICES,
      ...products,
      ...fakeUploads(),
      [SEND]: { status: 201, body: buybackOf({ id: 6, tradeProductId: 8 }) },
    });

    let sendCalls = 0;
    let markSecondPending: (() => void) | undefined;
    const secondPending = new Promise<void>((resolve) => {
      markSecondPending = resolve;
    });
    let releaseSecond: (() => void) | undefined;
    const firstFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback')) {
        keys.push(target.headers.get('idempotency-key'));
        sendCalls += 1;
        if (sendCalls === 2) {
          markSecondPending?.();
          await new Promise<void>((resolve) => {
            releaseSecond = resolve;
          });
          return new Response(JSON.stringify({ error: 'Aborted', code: 'unavailable' }), {
            status: 503,
            headers: { 'content-type': 'application/json' },
          });
        }
      }
      return firstFetch(target, init);
    });

    await press('Tạo yêu cầu Trade');
    await pick('Chọn mô hình', /HG Aerial/);
    await press('Mẫu không có trong danh mục');
    write(/^Tên mô hình/, 'Kit lạ');
    await pick('Thêm món muốn nhận', /CD-08/);
    await pick('Thêm món muốn nhận', /CD-09/);
    await press('Tiếp tục: thêm ảnh');

    const uploadInputs = screen.getAllByLabelText(/Thêm ảnh/);
    await chooseFiles(uploadInputs[0]!, 3);
    await chooseFiles(uploadInputs[1]!, 3);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 2 mô hình');
    await secondPending;

    // While the second item is still pending, the first accepted item is already gone from the stored draft.
    const storedJson = Array.from({ length: sessionStorage.length }, (_, i) =>
      sessionStorage.getItem(sessionStorage.key(i)!),
    ).join('\n');
    expect(storedJson).toContain('Kit lạ');
    expect(storedJson).not.toContain('HG Aerial');

    // Simulate reloading the tab while the second request is still pending.
    cleanup();
    releaseSecond?.();
    const retryRun = open('trade', '', {
      ...CHOICES,
      ...products,
      [SEND]: { status: 201, body: buybackOf({ id: 7, tradeProductId: 9 }) },
    });
    const retryFetch = globalThis.fetch;
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback'))
        keys.push(target.headers.get('idempotency-key'));
      return retryFetch(target, init);
    });

    expect(await screen.findByRole('heading', { name: /1\. Kit lạ .* CD-09/ })).toBeInTheDocument();
    expect(screen.queryByText(/HG Aerial/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 1 mô hình');
    await waitFor(() => {
      expect(retryRun.callsOf(SEND)).toHaveLength(1);
    });
    expect(retryRun.callsOf(SEND)[0]).toMatchObject({
      asset: { name: 'Kit lạ' },
      evidenceIds: [43, 44, 45],
      tradeProductId: 9,
    });
    expect(keys[2]).toBe(keys[1]);
  });

  it('keeps sending a batch after switching to Your requests, refreshes the list, notifies and prevents resending when reopened', async () => {
    const created: ReturnType<typeof buybackOf>[] = [];
    const started: (() => void)[] = [];
    const pending = Array.from({ length: 3 }, () => new Promise<void>((resolve) => started.push(resolve)));
    const release: (() => void)[] = [];
    const gates = Array.from({ length: 3 }, () => new Promise<void>((resolve) => release.push(resolve)));
    let sendCount = 0;

    const { callsOf } = open('sell', '', {
      ...CHOICES,
      ...fakeUploads(),
      [LIST]: () => ({ body: [...created] }),
      [SEND]: (body) => {
        const asset = (body as { asset?: { name?: string } }).asset;
        const nextId = 100 + created.length + 1;
        const row = buybackOf({
          id: nextId,
          code: `TM${String(nextId)}`,
          asset: { ...buybackOf().asset, name: asset?.name ?? `Kit ${String(nextId)}` },
        });
        created.push(row);
        return { status: 201, body: row };
      },
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback')) {
        const index = sendCount;
        sendCount += 1;
        started[index]?.();
        await gates[index];
      }
      return baseFetch(target, init);
    });

    await press('Gửi yêu cầu Thu mua');
    for (const label of ['Kit 1', 'Kit 2', 'Kit 3']) {
      await press('Mẫu không có trong danh mục');
      const fields = screen.getAllByLabelText(/^Tên mô hình/);
      fireEvent.change(fields.at(-1)!, { target: { value: label } });
    }
    await press('Tiếp tục: thêm ảnh');
    const uploadInputs = screen.getAllByLabelText(/Thêm ảnh/);
    await chooseFiles(uploadInputs[0]!, 3);
    await chooseFiles(uploadInputs[1]!, 3);
    await chooseFiles(uploadInputs[2]!, 3);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 3 mô hình');
    await pending[0];

    // Switch to "Your requests" while the first request is still in flight.
    await press(/^Yêu cầu của bạn/);
    expect(screen.queryByRole('button', { name: /Đang gửi/ })).toBeNull();

    release[0]?.();
    await pending[1];

    // Accepted item 1 is already removed from storage before item 2 finishes.
    const storedBeforeReopen = Array.from({ length: sessionStorage.length }, (_, i) =>
      sessionStorage.getItem(sessionStorage.key(i)!),
    ).join('\n');
    expect(storedBeforeReopen).not.toContain('Kit 1');
    expect(storedBeforeReopen).toContain('Kit 2');
    expect(storedBeforeReopen).toContain('Kit 3');

    // Reopen the basket while the batch is still running: already accepted item is gone and send stays disabled.
    await press('Gửi yêu cầu Thu mua');
    expect(await screen.findByRole('heading', { name: /1\. Kit 2/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Kit 1/ })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    const sendingButton = screen.getByRole('button', { name: 'Đang gửi…' });
    expect(sendingButton).toBeDisabled();
    fireEvent.click(sendingButton);

    await press(/^Yêu cầu của bạn/);
    release[1]?.();
    await pending[2];

    const storedAfterSecond = Array.from({ length: sessionStorage.length }, (_, i) =>
      sessionStorage.getItem(sessionStorage.key(i)!),
    ).join('\n');
    expect(storedAfterSecond).not.toContain('Kit 2');
    expect(storedAfterSecond).toContain('Kit 3');

    release[2]?.();

    expect(await screen.findByText('Đã gửi 3 yêu cầu. Shop sẽ báo giá cho bạn sớm.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /TM101/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /TM102/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /TM103/ })).toBeInTheDocument();
    expect(callsOf(SEND).map((call) => (call as { asset: { name: string } }).asset.name)).toEqual([
      'Kit 1',
      'Kit 2',
      'Kit 3',
    ]);
    await waitFor(() => {
      expect(sessionStorage.length).toBe(0);
    });
  });

  it.each([true, false])('stops a running batch on an account switch (visibility event: %s)', async (hasEvent) => {
    let signedIn: typeof ACCOUNT | null = ACCOUNT;
    let markFirstPending: (() => void) | undefined;
    const firstPending = new Promise<void>((resolve) => {
      markFirstPending = resolve;
    });
    let releaseFirst: (() => void) | undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let sendCount = 0;

    const { callsOf } = open('sell', '', {
      ...CHOICES,
      ...fakeUploads(),
      'GET /api/v1/auth/me': () => ({ body: { user: signedIn } }),
      [SEND]: { status: 201, body: buybackOf({ id: 101, code: 'TM101' }) },
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback')) {
        sendCount += 1;
        if (sendCount === 1) {
          markFirstPending?.();
          await firstGate;
        }
      }
      return baseFetch(target, init);
    });

    await press('Gửi yêu cầu Thu mua');
    for (const label of ['Kit 1', 'Kit 2']) {
      await press('Mẫu không có trong danh mục');
      const fields = screen.getAllByLabelText(/^Tên mô hình/);
      fireEvent.change(fields.at(-1)!, { target: { value: label } });
    }
    await press('Tiếp tục: thêm ảnh');
    const uploadInputs = screen.getAllByLabelText(/Thêm ảnh/);
    await chooseFiles(uploadInputs[0]!, 3);
    await chooseFiles(uploadInputs[1]!, 3);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 2 mô hình');
    await firstPending;

    await press(/^Yêu cầu của bạn/);

    // Another account becomes active in this browser before the first request returns.
    signedIn = { ...ACCOUNT, id: 99 };
    if (hasEvent) {
      document.dispatchEvent(new Event('visibilitychange'));
      await waitFor(() => {
        expect(callsOf(LIST)).toHaveLength(2);
      });
    }

    releaseFirst?.();
    await waitFor(() => {
      expect(callsOf(LIST)).toHaveLength(2);
      expect(callsOf(SEND)).toHaveLength(1);
      const storedJson = Array.from({ length: sessionStorage.length }, (_, i) =>
        sessionStorage.getItem(sessionStorage.key(i)!),
      ).join('\n');
      expect(storedJson).not.toContain('Kit 1');
      expect(storedJson).toContain('Kit 2');
    });

    expect(callsOf(SEND)).toHaveLength(1);
    expect(screen.queryByText(/Đã gửi \d+ yêu cầu/)).toBeNull();
  });

  it('disables the photo uploader visually and for keyboard while a batch is sending, then re-enables on refusal', async () => {
    let markPending: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      markPending = resolve;
    });
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const { callsOf } = open('sell', '', {
      ...CHOICES,
      ...fakeUploads(),
      [SEND]: refusal(409, 'TRADE_ITEM_UNAVAILABLE'),
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback')) {
        markPending?.();
        await gate;
      }
      return baseFetch(target, init);
    });

    await press('Gửi yêu cầu Thu mua');
    await press('Mẫu không có trong danh mục');
    write(/^Tên mô hình/, 'Kit 1');
    await press('Tiếp tục: thêm ảnh');
    await chooseFiles(photoField(), 3);
    expect(callsOf('POST /api/v1/uploads')).toHaveLength(3);

    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 1 mô hình');
    await pending;

    const input = photoField();
    expect(input).toBeDisabled();
    expect(input.closest('label')).toHaveClass('is-disabled');
    const removeButtons = screen.getAllByRole('button', { name: /^Bỏ anh-/ });
    expect(removeButtons).toHaveLength(3);
    for (const button of removeButtons) expect(button).toBeDisabled();

    fireEvent.change(input, { target: { files: [new File(['x'], 'anh-extra.png', { type: 'image/png' })] } });
    expect(callsOf('POST /api/v1/uploads')).toHaveLength(3);

    release?.();
    expect(await screen.findByText(/Chưa gửi được mô hình này/)).toBeInTheDocument();
    expect(photoField()).toBeEnabled();
    expect(photoField().closest('label')).not.toHaveClass('is-disabled');
    for (const button of screen.getAllByRole('button', { name: /^Bỏ anh-/ })) expect(button).toBeEnabled();
  });
});

describe('the requests of a service', () => {
  it('lists only those of this service and finds them by state and words', async () => {
    open('sell', '', {
      [LIST]: { body: [buybackOf(), buybackOf({ id: 4, code: 'TM4', status: 'quoted' }), buybackOf(DECIDED_TRADE)] },
    });
    expect(await screen.findByText('Hiển thị 1 - 2 / 2 yêu cầu')).toBeInTheDocument();
    await press(/^Cần bạn xử lý/);
    expect(screen.queryByRole('button', { name: /TM5/ })).toBeNull();
    write(/^Tìm/, 'zzz');
    await press('Xóa bộ lọc tìm kiếm');
    expect(screen.getByRole('button', { name: /TM4/ })).toBeInTheDocument();
  });

  it('turns to the page of the request a notice links to', async () => {
    const requests = Array.from({ length: 8 }, (_, index) =>
      buybackOf({ id: 12 - index, code: `TM${String(12 - index)}` }),
    );
    open('sell', 'yeucau=5', { [LIST]: { body: requests }, [REQUEST]: { body: buybackOf() } });
    expect(await screen.findByText('Trang 2/2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /TM5/ })).toHaveAttribute('aria-pressed', 'true');
    await press('← Trước');
    expect(screen.getByText('Trang 1/2')).toBeInTheDocument();
  });

  it('offers to try again when the shop does not answer', async () => {
    const answers = [{ status: 500 }, { body: [buybackOf()] }];
    open('sell', '', { [LIST]: () => answers.shift() ?? {} });
    const alert = await screen.findByRole('alert');
    expect(alert).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: /TM5/ })).toBeInTheDocument();
  });

  it('shows a retry alert instead of the guest panel when checking the session fails', async () => {
    let isOffline = true;
    open('sell', '', {
      'GET /api/v1/auth/me': () => {
        if (isOffline) throw new TypeError('Failed to fetch');
        return { body: { user: ACCOUNT } };
      },
      [LIST]: { body: [buybackOf()] },
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa kết nối được cửa hàng. Kiểm tra kết nối và thử lại.');
    expect(screen.queryByRole('link', { name: 'Đăng nhập để gửi hoặc theo dõi mô hình' })).toBeNull();
    isOffline = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: /TM5/ })).toBeInTheDocument();
  });

  it('explains why condition options failed to load and lets the customer retry', async () => {
    let isFailed = true;
    open('sell', '', {
      ...CHOICES,
      'GET /api/v1/condition-nodes': () => (isFailed ? { status: 500 } : CHOICES['GET /api/v1/condition-nodes']),
    });
    await press('Gửi yêu cầu Thu mua');
    await press('Mẫu không có trong danh mục');
    fireEvent.click(screen.getByRole('radio', { name: '2hand' }));
    await press(/^Tình trạng/);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa thực hiện được. Vui lòng thử lại sau ít phút.');
    isFailed = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: /^Khớp/ })).toBeInTheDocument();
  });
});

describe('a unit at the shop', () => {
  const openRequest = (service: 'sell' | 'trade', request: ReturnType<typeof buybackOf>, answer: object) =>
    open(service, 'yeucau=5', { [LIST]: { body: [request] }, [REQUEST]: { body: request }, [ACTION]: answer });

  it('takes the final price of a trade and shows how to pay the difference', async () => {
    const accepted = buybackOf({
      ...{ ...DECIDED_TRADE, status: 'awaiting_payout' },
      differenceTransfer: { amountVnd: 610_000, memo: 'TM5', account: null },
    });
    const { callsOf } = openRequest('trade', buybackOf(DECIDED_TRADE), { body: accepted });
    expect(await screen.findByText('Bạn trả thêm 610.000 ₫')).toBeInTheDocument();
    await press('Chấp nhận báo giá cuối này');
    expect(await screen.findByText('Chuyển 610.000 ₫ chênh lệch cho shop')).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([{ action: 'accept', expectedVersion: 3 }]);
  });

  it('shows the request as it is now when the shop was faster', async () => {
    const states = [buybackOf({ status: 'quoted' }), buybackOf({ status: 'cancelled' })];
    open('sell', 'yeucau=5', {
      [LIST]: { body: [buybackOf({ status: 'quoted' })] },
      [REQUEST]: () => ({ body: states.shift() }),
      [ACTION]: refusal(409, 'BUYBACK_STATE_CHANGED'),
    });
    fireEvent.change(await screen.findByLabelText('Chi tiết tình trạng, thỏa thuận và quyết định'), {
      target: { value: 'Không bán nữa' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Hủy yêu cầu', hidden: true }));
    expect(await screen.findByText('Yêu cầu đã đóng.')).toBeInTheDocument();
  });

  it('keeps typed tracking input and skips extra reload when an action fails with 500', async () => {
    const { callsOf } = openRequest('sell', buybackOf({ status: 'quoted' }), { status: 500 });
    fireEvent.change(await screen.findByLabelText(/^Mã vận đơn/), { target: { value: 'VN999' } });
    await press('Xác nhận đã gửi mô hình');
    expect(await screen.findByText('Chưa thực hiện được. Vui lòng thử lại sau ít phút.')).toBeInTheDocument();
    const trackingAfterError = screen.getByLabelText(/^Mã vận đơn/);
    expect(trackingAfterError).toBeInTheDocument();
    expect(trackingAfterError).toBeEnabled();
    expect(trackingAfterError).toHaveValue('VN999');
    expect(callsOf(REQUEST)).toHaveLength(1);
  });

  it('sends the video the shop asks for', async () => {
    const asked = buybackOf({ status: 'need_more_evidence', evidenceRequest: 'Quay rõ khớp vai.' });
    const { callsOf } = open('sell', 'yeucau=5', {
      ...fakeUploads(),
      ...{ [LIST]: { body: [asked] }, [REQUEST]: { body: asked }, [ACTION]: { body: buybackOf() } },
    });
    expect(await screen.findByText('Quay rõ khớp vai.')).toBeInTheDocument();
    const field = screen.getByLabelText('Tải thêm ảnh/video');
    await chooseFiles(field, 1, 'video/mp4');
    // The browser of the tests does not count a file set by a script, so its button would refuse.
    fireEvent.submit(field);
    expect(await screen.findByText(/Shop đang xem ảnh và định giá/)).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([{ action: 'add_evidence', expectedVersion: 3, evidenceIds: [40] }]);
  });

  it('says where the unit goes, asks for another look and accepts the terms of a return', async () => {
    const states = [buybackOf({ status: 'awaiting_item' }), buybackOf({ status: 'reinspection_requested' })];
    const { callsOf } = openRequest('sell', buybackOf({ status: 'quoted' }), () => ({ body: states.shift() }));
    fireEvent.change(await screen.findByLabelText(/^Mã vận đơn/), { target: { value: ' VN123 ' } });
    await press('Xác nhận đã gửi mô hình');
    expect(await screen.findByText('Shop đang chờ nhận kiện hàng của bạn.')).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([
      { action: 'send_item', expectedVersion: 3, inboundReference: 'VN123', inboundCod: false },
    ]);
  });

  it('compares what was declared with what the shop found, and folds the rest', async () => {
    const issue = { type: 'broken_part' as const, quantity: 1, description: 'Ngón tay' };
    openRequest(
      'sell',
      buybackOf({
        ...{ status: 'returning', inspectedIssues: [issue], inspection: 'Gãy ngón tay trái.' },
        comparison: {
          ...{ declaredIssueCount: 0, inspectedIssueCount: 1, newIssueCount: 1, resolvedIssueCount: 0 },
          ...{ initialDeductionVnd: 0, finalDeductionVnd: 0, deductionDifferenceVnd: 0 },
        },
        returnTerms: { accepted: false, details: 'Shop trả phí gửi.', tracking: null },
      }),
      { body: buybackOf({ status: 'cancelled' }) },
    );
    expect(await screen.findByText('Chênh lệch · 1 lỗi mới')).toBeInTheDocument();
    expect(screen.getByText('(Ngón tay)')).toBeInTheDocument();
    expect(screen.getByText('30% × S (−126.000 ₫)')).toBeInTheDocument();
    await press('Chấp nhận điều kiện trả lại và chi phí');
    expect(await screen.findByText('Yêu cầu đã đóng.')).toBeInTheDocument();
  });

  it('asks the customer to sign in again and skips extra reload when an action answers 401', async () => {
    const { callsOf } = openRequest('sell', buybackOf({ status: 'quoted' }), {
      status: 401,
      body: { error: 'Expired', code: 'unauthorized' },
    });
    fireEvent.change(await screen.findByLabelText(/^Mã vận đơn/), { target: { value: 'VN999' } });
    await press('Xác nhận đã gửi mô hình');
    expect(await screen.findByText('Phiên đăng nhập đã hết. Hãy đăng nhập lại.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Đăng nhập để gửi hoặc theo dõi mô hình' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=/services/sell',
    );
    expect(callsOf(REQUEST)).toHaveLength(1);
  });
});
