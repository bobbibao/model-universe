import { ToastProvider } from '@mu/ui';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { TradeInSection } from '@/features/trade-in/components/trade-in-section';
import { AllRequestsIsland } from '@/features/trade-in/islands/all-requests.island';
import type { TradeInService } from '@/features/trade-in/trade-in';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { buybackOf, DECIDED_TRADE, pawnOf, QUOTED_PAWN, RUNNING_PAWN } from './trade-in-fixtures';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const address = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/services/sell',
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

const SIGNED_IN = { 'GET /api/v1/auth/me': { body: { user: ACCOUNT } } };
const FAMILY = {
  ...{ id: 3, name: 'HG Aerial', brandName: 'Bandai', modelCode: 'HG-AERIAL', scale: '1/144', imageUrl: null },
};
const CHOICES = {
  'GET /api/v1/model-families': { body: [FAMILY] },
  'GET /api/v1/condition-nodes': { body: [] },
  'GET /api/v1/products': {
    body: { items: [{ id: 8, name: 'CD-08', imageUrl: '/uploads/b.webp', listPriceVnd: 900_000, partnerId: null }] },
  },
  'POST /api/v1/buyback/estimate': { body: { estimate: buybackOf().estimate } },
};
const LIST = 'GET /api/v1/buyback';
const SEND = 'POST /api/v1/buyback';
const ACTION = 'POST /api/v1/buyback/5/actions';
const PAWN_ACTION = 'POST /api/v1/pawn/9/actions';

const open = (service: TradeInService, search: string, answers: Parameters<typeof fakeVisitorApi>[0]) => {
  address.search = search;
  const api = fakeVisitorApi({ ...SIGNED_IN, ...answers });
  renderPage(
    <ToastProvider>
      <SessionProvider>
        <TradeInSection locale="vi" service={service} />
      </SessionProvider>
    </ToastProvider>,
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
const confirm = async (label: string, reason?: [RegExp, string]): Promise<void> => {
  await press(label);
  const dialog = await screen.findByRole('alertdialog');
  if (reason) fireEvent.change(within(dialog).getByLabelText(reason[0]), { target: { value: reason[1] } });
  fireEvent.click(within(dialog).getByRole('button', { name: label }));
};

/** The storage answers every upload with the next file. */
const fakeUploads = () => {
  let id = 40;
  return {
    'POST /api/v1/uploads': () => ({
      status: 201,
      body: { uploadId: '4b0f3f0e-0000-4000-8000-000000000001', url: 'https://files.example/a', headers: {} },
    }),
    'PUT /a': {},
    'POST /api/v1/uploads/4b0f3f0e-0000-4000-8000-000000000001/complete': () => ({ status: 201, body: { id: id++ } }),
  };
};
const addPhotos = async (label: RegExp, count: number): Promise<void> => {
  for (let index = 1; index <= count; index++) {
    const name = `anh-${String(index)}.png`;
    fireEvent.change(screen.getByLabelText(label), {
      target: { files: [new File(['x'], name, { type: 'image/png' })] },
    });
    await screen.findByText(name);
    await waitFor(() => {
      expect(screen.getByLabelText(label)).toBeEnabled();
    });
  }
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sending a unit', () => {
  it('tells what signing in is good for', async () => {
    address.search = '';
    open('sell', '', { 'GET /api/v1/auth/me': { body: { user: null } } });
    expect(await screen.findByText(/Đăng nhập để xem giá thu dự kiến/)).toBeInTheDocument();
  });

  it('shows the difference of a trade, keeps a refused unit and sends it again with the same key', async () => {
    const keys: (string | null)[] = [];
    const answers = [refusal(409, 'TRADE_ITEM_UNAVAILABLE'), { status: 201, body: buybackOf({ id: 6 }) }];
    const { callsOf } = open('trade', '', {
      ...CHOICES,
      ...fakeUploads(),
      [LIST]: { body: [] },
      [SEND]: () => answers.shift() ?? {},
    });
    const answer = globalThis.fetch;
    vi.stubGlobal('fetch', (target: Request | string, init?: RequestInit) => {
      if (target instanceof Request && target.method === 'POST' && target.url.endsWith('/api/v1/buyback'))
        keys.push(target.headers.get('idempotency-key'));
      return answer(target, init);
    });
    fireEvent.focus(await screen.findByLabelText('Tìm mô hình của bạn'));
    await press(/HG Aerial/);
    expect(await screen.findByText('294.000 ₫')).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText('Món bạn muốn nhận'));
    await press(/CD-08/);
    const difference = await screen.findByText(/Dự kiến bạn trả thêm/);
    const member = screen.getByText(/^Giá thành viên/).textContent;
    const vnd = (text: string | null): number => Number(text?.replaceAll(/\D/g, ''));
    expect(vnd(difference.textContent)).toBe(vnd(member) - 294_000);

    await addPhotos(/^Ảnh mô hình/, 3);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 1 mô hình');
    expect(await screen.findByText(/Món bạn muốn nhận không còn/)).toBeInTheDocument();
    await press('Gửi 1 mô hình');
    await waitFor(() => {
      expect(callsOf(LIST)).toHaveLength(2);
    });
    expect(callsOf(SEND)).toHaveLength(2);
    expect(callsOf(SEND)[1]).toMatchObject({
      ...{ modelFamilyId: 3, referenceCondition: 'new', itemTypeKey: 'new', conditionNodeIds: [] },
      ...{ evidenceIds: [40, 41, 42], declaredIssues: [], tradeProductId: 8, confirmations: true },
      asset: { name: 'HG Aerial', modelCode: 'HG-AERIAL', assemblyState: 'unassembled', defects: 'Không lỗi' },
    });
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
  });

  it('sends a described unit without a price of the page', async () => {
    const { callsOf } = open('sell', '', {
      ...CHOICES,
      ...fakeUploads(),
      [LIST]: { body: [] },
      [SEND]: { status: 201, body: buybackOf({ status: 'need_more_evidence' }) },
      'POST /api/v1/buyback/estimate': {
        body: { estimate: { ...buybackOf().estimate, manualReview: 'no_reference_price', estimateVnd: null } },
      },
    });
    await press('Mẫu không có trong shop');
    fireEvent.change(screen.getByLabelText(/^Tên mô hình/), { target: { value: 'Kit lạ' } });
    fireEvent.click(screen.getByRole('radio', { name: /2hand/ }));
    fireEvent.change(screen.getByLabelText('Ghi chú tình trạng'), { target: { value: 'Gãy tay trái' } });
    expect(await screen.findByText('Shop báo giá riêng')).toBeInTheDocument();
    await addPhotos(/^Ảnh mô hình/, 3);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi xác nhận/ }));
    await press('Gửi 1 mô hình');
    expect((await screen.findAllByText(/Shop cần thêm video trước khi báo giá/)).length).toBeGreaterThan(0);
    const [sent] = callsOf(SEND);
    expect(sent).toMatchObject({
      ...{ referenceCondition: 'preowned', otherCondition: 'Gãy tay trái' },
      declaredIssues: [{ type: 'other', quantity: 1, description: 'Gãy tay trái' }],
      asset: { name: 'Kit lạ', modelCode: 'Kit lạ', boxCondition: 'Theo mô tả của khách', defects: 'Gãy tay trái' },
    });
    expect(sent).not.toHaveProperty('modelFamilyId');
  });

  it('lists only the requests of this service, with those that wait for the customer marked', async () => {
    open('sell', '', {
      ...CHOICES,
      [LIST]: { body: [buybackOf(), buybackOf({ id: 4, code: 'TM4', status: 'quoted' }), buybackOf(DECIDED_TRADE)] },
    });
    expect(await screen.findByRole('tab', { name: 'Yêu cầu của bạn (2)' })).toHaveAttribute('data-state', 'active');
    expect(screen.getByRole('link', { name: 'Mở yêu cầu TM5' })).toHaveTextContent('Xem chi tiết');
    const waiting = screen.getByRole('link', { name: 'Mở yêu cầu TM4' });
    expect(waiting).toHaveTextContent('Tiếp tục');
    expect(waiting).toHaveAttribute('href', '/services/sell?yeucau=4');
  });
});

describe('a unit at the shop', () => {
  const REQUEST = 'GET /api/v1/buyback/5';

  it('takes the final price of a trade and shows how to pay the difference', async () => {
    const accepted = buybackOf({
      ...{ ...DECIDED_TRADE, status: 'awaiting_payout' },
      differenceTransfer: { amountVnd: 610_000, memo: 'TM5', account: null },
    });
    const { callsOf } = open('trade', 'yeucau=5', {
      [REQUEST]: { body: buybackOf(DECIDED_TRADE) },
      [ACTION]: { body: accepted },
    });
    expect(await screen.findByText('Bạn trả thêm')).toBeInTheDocument();
    await confirm('Đồng ý giá chốt');
    const section = await screen.findByRole('region', { name: 'Trả phần chênh lệch' });
    expect(within(section).getByText('610.000 ₫')).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([{ action: 'accept', expectedVersion: 3 }]);
  });

  it('waits for the approval of what the shop pays back', async () => {
    const quote = buybackOf(DECIDED_TRADE).tradeQuote;
    open('trade', 'yeucau=5', {
      [REQUEST]: { body: buybackOf({ ...DECIDED_TRADE, tradeQuote: quote && { ...quote, differenceVnd: -20_000 } }) },
    });
    expect(await screen.findByText(/cần Admin duyệt/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đồng ý giá chốt' })).toBeDisabled();
  });

  it('shows the request as it is now when the shop was faster', async () => {
    const states = [buybackOf({ status: 'quoted' }), buybackOf({ status: 'cancelled' })];
    open('sell', 'yeucau=5', {
      [REQUEST]: () => ({ body: states.shift() }),
      [ACTION]: refusal(409, 'BUYBACK_STATE_CHANGED'),
    });
    await confirm('Hủy yêu cầu', [/^Lý do hủy/, 'Không bán nữa']);
    expect(await screen.findByText('Yêu cầu đã đóng.')).toBeInTheDocument();
  });

  it('sends the video the shop asks for', async () => {
    const { callsOf } = open('sell', 'yeucau=5', {
      ...fakeUploads(),
      [REQUEST]: { body: buybackOf({ status: 'need_more_evidence', evidenceRequest: 'Quay rõ khớp vai.' }) },
      [ACTION]: { body: buybackOf() },
    });
    expect(await screen.findByText('Quay rõ khớp vai.')).toBeInTheDocument();
    await addPhotos(/^Ảnh hoặc video thêm/, 1);
    await press('Gửi bổ sung');
    expect(await screen.findByText(/Shop đang xem ảnh và định giá/)).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([{ action: 'add_evidence', expectedVersion: 3, evidenceIds: [40] }]);
  });

  it('knows no request of somebody else', async () => {
    open('sell', 'yeucau=5', { [REQUEST]: { status: 404, body: { error: 'Not found.', code: 'not_found' } } });
    expect(await screen.findByText(/Không tìm thấy yêu cầu này/)).toBeInTheDocument();
  });
});

describe('a pawn contract', () => {
  const CONTRACT = 'GET /api/v1/pawn/9';

  it('accepts the loan only with both conditions', async () => {
    const { callsOf } = open('pawn', 'yeucau=9', {
      [CONTRACT]: { body: pawnOf(QUOTED_PAWN) },
      [PAWN_ACTION]: { body: pawnOf({ ...QUOTED_PAWN, status: 'accepted', version: 3 }) },
    });
    expect(await screen.findByText('229.746 ₫')).toBeInTheDocument();
    const accept = screen.getByRole('button', { name: 'Chấp nhận điều khoản' });
    fireEvent.click(screen.getByRole('checkbox', { name: /đúng tiền cầm/ }));
    expect(accept).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /điều kiện xử lý/ }));
    fireEvent.click(accept);
    expect(await screen.findByRole('region', { name: 'Hợp đồng đã ký' })).toBeInTheDocument();
    expect(callsOf(PAWN_ACTION)).toEqual([
      { action: 'accept', expectedVersion: 2, termsAccepted: true, disposalTermsAccepted: true },
    ]);
  });

  it('shows what redeeming costs, and asks for whole days more', async () => {
    const { callsOf } = open('pawn', 'yeucau=9', {
      [CONTRACT]: { body: pawnOf(RUNNING_PAWN) },
      [PAWN_ACTION]: {
        body: pawnOf({
          ...RUNNING_PAWN,
          extensionRequest: {
            ...{ proposedDueAt: '2027-02-02T03:00:00.000Z', reason: 'Chờ lương', creditDueVnd: 7_000 },
            creditReceivedVnd: 2_000,
          },
        }),
      },
    });
    expect((await screen.findAllByText('213.169 ₫')).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText(/^Ngày đáo hạn mới/), { target: { value: '2027-02-02' } });
    fireEvent.change(screen.getByLabelText(/^Lý do gia hạn/), { target: { value: 'Chờ lương' } });
    await press('Yêu cầu gia hạn');
    // Only what is still missing of the prepaid interest.
    expect(await screen.findByText('5.000 ₫')).toBeInTheDocument();
    expect(callsOf(PAWN_ACTION)).toEqual([
      {
        ...{ action: 'request_extension', expectedVersion: 2, details: 'Chờ lương' },
        proposedDueAt: '2027-02-02T03:00:00.000Z',
      },
    ]);
  });

  it('changes nothing about the unit while the shop checks', async () => {
    open('pawn', 'yeucau=9', { [CONTRACT]: { body: pawnOf({ ...RUNNING_PAWN, governance: { disputed: true } }) } });
    expect(await screen.findByText(/Hợp đồng đang được kiểm tra/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yêu cầu gia hạn' })).not.toBeInTheDocument();
  });

  it('agrees to a settlement with the signed copy and the account for the surplus', async () => {
    const statement = {
      ...{ agreementText: 'Phụ lục thử.', asOf: '2027-02-01T03:00:00.000Z', costs: [], interestAppliedVnd: 20_000 },
      ...{ interestVnd: 20_000, netProceedsVnd: 400_000, orderId: 1, orderItemId: 1, payoutAccount: null },
      ...{ previousProceedsVnd: 0, principalAppliedVnd: 210_000, receiptId: 1, receiptReference: 'FT1' },
      ...{ refundIds: [], remainingVnd: 0, signatureEvidenceIds: [], status: 'offered' as const },
      ...{ rule: 'documented_costs_principal_interest_surplus_v1' as const, surplusVnd: 170_000 },
    };
    const decision = 'POST /api/v1/pawn/9/disposal/decision';
    const { callsOf } = open('pawn', 'yeucau=9', {
      ...fakeUploads(),
      [CONTRACT]: { body: pawnOf({ ...QUOTED_PAWN, status: 'disposed', disposalStatement: statement }) },
      [decision]: { body: pawnOf({ status: 'disposed', disposalStatement: { ...statement, status: 'accepted' } }) },
    });
    await screen.findByText('170.000 ₫');
    await addPhotos(/^Ảnh phụ lục đã ký/, 1);
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    await press('Đồng ý phụ lục đã ký');
    expect(await screen.findByText(/Hãy điền đủ ngân hàng/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Số tài khoản/), { target: { value: '0000 000 000' } });
    fireEvent.change(screen.getByLabelText(/^Tên chủ tài khoản/), { target: { value: 'AN NGUYEN' } });
    fireEvent.change(screen.getByLabelText(/^Ngân hàng nhận/), { target: { value: 'Vietcombank' } });
    await press('Đồng ý phụ lục đã ký');
    expect(await screen.findByText(/Bạn đã đồng ý phụ lục này/)).toBeInTheDocument();
    expect(callsOf(decision)).toEqual([
      {
        ...{ decision: 'accept', expectedVersion: 2, termsAccepted: true, costsAccepted: true },
        ...{ accrualAcknowledged: true, evidenceIds: [40] },
        payoutAccount: { bankName: 'Vietcombank', accountNumber: '0000000000', holderName: 'AN NGUYEN' },
      },
    ]);
  });
});

describe('all requests in one place', () => {
  it('lists what was sold, traded and pawned, the newest first, and finds one of them', async () => {
    fakeVisitorApi({
      ...SIGNED_IN,
      [LIST]: {
        body: [
          buybackOf(),
          buybackOf({ ...DECIDED_TRADE, id: 6, code: 'TM6', createdAt: '2026-12-25T03:00:00.000Z' }),
          buybackOf({ id: 7, code: 'TM7', status: 'cancelled', createdAt: '2026-12-20T03:00:00.000Z' }),
        ],
      },
      'GET /api/v1/pawn': { body: [pawnOf({ createdAt: '2026-12-26T03:00:00.000Z' })] },
    });
    renderPage(
      <SessionProvider>
        <PageTexts locale="vi" namespaces={['account', 'refusals', 'tradeIn']}>
          <AllRequestsIsland />
        </PageTexts>
      </SessionProvider>,
    );
    const paths = (): readonly (string | null)[] =>
      screen.queryAllByRole('link', { name: /^Mở yêu cầu/ }).map((link) => link.getAttribute('href'));
    await screen.findByRole('link', { name: 'Mở yêu cầu CC9' });
    expect(paths()).toEqual([
      '/services/pawn?yeucau=9',
      '/services/trade?yeucau=6',
      '/services/sell?yeucau=5',
      '/services/sell?yeucau=7',
    ]);

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Cần bạn xử lý (1)' }));
    expect(paths()).toEqual(['/services/trade?yeucau=6']);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'tm7' } });
    expect(screen.getByText('Không có yêu cầu nào như vậy.')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Đã xong hoặc đã đóng (1)' }));
    expect(paths()).toEqual(['/services/sell?yeucau=7']);
  });

  it('says why it cannot show them and asks again', async () => {
    let isDown = true;
    fakeVisitorApi({
      ...SIGNED_IN,
      [LIST]: () => (isDown ? refusal(503, 'UNAVAILABLE') : { body: [] }),
      'GET /api/v1/pawn': { body: [] },
    });
    renderPage(
      <SessionProvider>
        <PageTexts locale="vi" namespaces={['account', 'refusals', 'tradeIn']}>
          <AllRequestsIsland />
        </PageTexts>
      </SessionProvider>,
    );
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    isDown = false;
    fireEvent.click(retry);
    expect(await screen.findByText('Bạn chưa gửi yêu cầu nào')).toBeInTheDocument();
  });
});
