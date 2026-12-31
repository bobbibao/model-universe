import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import { SessionProvider } from '@/features/session/components/session-provider';
import { PawnPage } from '@/features/trade-in/pages/pawn-page';
import { renderPage } from './render-page';
import { pawnOf, QUOTED_PAWN, RUNNING_PAWN } from './trade-in-fixtures';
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

const LIST = 'GET /api/v1/pawn';
const CONTRACT = 'GET /api/v1/pawn/9';
const ACTION = 'POST /api/v1/pawn/9/actions';
const NOTICES = 'GET /api/v1/notifications';

const noticesOf = (...items: readonly unknown[]) => ({
  body: { items, page: 1, perPage: 50, total: items.length, unreadCount: 0 },
});

const open = (contract: ReturnType<typeof pawnOf> | null, answers: Parameters<typeof fakeVisitorApi>[0] = {}) => {
  address.search = contract ? 'yeucau=9' : '';
  const api = fakeVisitorApi({
    'GET /api/v1/auth/me': { body: { user: ACCOUNT } },
    [LIST]: { body: contract ? [contract] : [] },
    [CONTRACT]: { body: contract },
    [NOTICES]: noticesOf(),
    ...answers,
  });
  renderPage(
    <SessionProvider>
      <PawnPage locale="vi" faqTitle="Câu hỏi" questions={[]} />
      <ToastHost closeLabel="Đóng" />
    </SessionProvider>,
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
const write = (field: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(field), { target: { value } });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the pawn page', () => {
  it('shows who is not signed in how it works', async () => {
    open(null, { 'GET /api/v1/auth/me': refusal(401, 'signed_out') });
    expect(await screen.findByRole('link', { name: 'Đăng nhập để yêu cầu hoặc theo dõi cầm cố' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=/services/pawn',
    );
    expect(screen.queryByRole('heading', { name: 'Chưa có yêu cầu nào' })).not.toBeInTheDocument();
  });

  it('opens the contract a notice of the shop is about', async () => {
    const notice = { id: 1, kind: 'pawn_due', entityId: 9, readAt: null, createdAt: '2026-12-24T03:00:00.000Z' };
    open(null, {
      [CONTRACT]: { body: pawnOf(RUNNING_PAWN) },
      [NOTICES]: noticesOf(
        { ...notice, details: { days: 5, dueAt: '2027-01-23T03:00:00.000Z' } },
        { ...notice, id: 2, kind: 'order_shipped', details: {} },
      ),
    });
    await press(/^Hợp đồng #9: nhắc trước 5 ngày/);
    expect(await screen.findByRole('heading', { name: 'HG Aerial', level: 2 })).toBeInTheDocument();
  });

  it('shows an error message with retry when contracts fail to load', async () => {
    let shouldFail = true;
    open(null, { [LIST]: () => (shouldFail ? { status: 500 } : { body: [pawnOf(QUOTED_PAWN)] }) });
    const alert = await screen.findByRole('alert');
    expect(screen.queryByRole('heading', { name: 'Chưa có yêu cầu nào' })).toBeNull();
    shouldFail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: /#9/ })).toBeInTheDocument();
  });

  it('accepts the loan with both conditions', async () => {
    const { callsOf } = open(pawnOf(QUOTED_PAWN), {
      [ACTION]: { body: pawnOf({ ...QUOTED_PAWN, status: 'accepted', version: 3 }) },
    });
    expect(await screen.findByText('19.746 ₫')).toBeInTheDocument();
    for (const box of screen.getAllByRole('checkbox')) {
      expect(box).toBeRequired();
      fireEvent.click(box);
    }
    await press('Chấp nhận đúng điều khoản này');
    expect(await screen.findByRole('heading', { name: 'Thỏa thuận đã ký' })).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([
      { action: 'accept', expectedVersion: 2, termsAccepted: true, disposalTermsAccepted: true },
    ]);
  });

  it('sends the signed contract', async () => {
    const accepted = { ...QUOTED_PAWN, status: 'accepted' as const };
    const { callsOf } = open(pawnOf(accepted), {
      ...fakeUploads(),
      [ACTION]: { body: pawnOf({ ...accepted, contractEvidenceIds: [40] }) },
    });
    const field = await screen.findByLabelText('Tải ảnh chụp hợp đồng đã ký');
    await chooseFiles(field, 1);
    expect(await screen.findByText('anh-0')).toBeInTheDocument();
    await press('Gửi ảnh thỏa thuận đã ký');
    expect(await screen.findByText(/Shop đang kiểm tra chữ ký hai bên/)).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([{ action: 'attach_contract', expectedVersion: 2, evidenceIds: [40] }]);
  });

  it('shows what redeeming costs, and asks for more time', async () => {
    const { callsOf } = open(pawnOf(RUNNING_PAWN), {
      [ACTION]: {
        body: pawnOf({
          ...RUNNING_PAWN,
          extensionRequest: {
            ...{ proposedDueAt: '2027-02-02T03:00:00.000Z', reason: 'Chờ lương', creditDueVnd: 7_000 },
            creditReceivedVnd: 0,
          },
        }),
      },
    });
    expect(await screen.findByText('213.169 ₫')).toBeInTheDocument();
    write(/^Ngày đáo hạn mới/, '2027-02-02T10:00');
    write('Ghi chú cho shop', 'Chờ lương');
    await press('Yêu cầu gia hạn ngày đáo hạn');
    expect(await screen.findByText(/chuyển trước 7.000 ₫ với nội dung CC9 GIA HAN/)).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([
      {
        ...{ action: 'request_extension', expectedVersion: 2, details: 'Chờ lương' },
        proposedDueAt: new Date(2027, 1, 2, 10).toISOString(),
      },
    ]);
  });

  it('asks for the money that is left after redeeming', async () => {
    const refund = 'POST /api/v1/pawn/9/credit-refund-request';
    const contract = pawnOf({
      ...{ ...RUNNING_PAWN, status: 'returned', paidAt: '2027-01-02T03:00:00.000Z', redeemTransfer: null },
      balance: { ...pawnOf(RUNNING_PAWN).balance, remainingVnd: 0, surplusCreditVnd: 9_000 },
      refunds: [{ id: 3, status: 'requested', amountVnd: 2_000, createdAt: '2027-01-03T03:00:00.000Z' }],
    });
    const { callsOf } = open(contract, {
      [refund]: { status: 201, body: { id: 4, status: 'requested', amountVnd: 7_000, createdAt: contract.createdAt } },
    });
    // What is on its way back already is not asked for twice.
    expect(await screen.findByLabelText('Số tiền (VND)')).toHaveValue(7_000);
    write(/^Ngân hàng nhận/, '970436');
    write('Số tài khoản', '0123 456 789');
    write('Tên chủ tài khoản', 'AN NGUYEN');
    write(/^Ghi chú cho shop \(lý do/, 'Trả dư');
    await press('Gửi yêu cầu hoàn tiền');
    expect(await screen.findByText(/^Đã gửi yêu cầu\. Theo dõi trạng thái/)).toBeInTheDocument();
    expect(callsOf(refund)).toEqual([
      {
        ...{ amountVnd: 7_000, reason: 'Trả dư' },
        account: { bank: '970436', number: '0123456789', holder: 'AN NGUYEN' },
      },
    ]);
  });
});

describe('the settlement after the shop sold a pawned unit', () => {
  const DECISION = 'POST /api/v1/pawn/9/disposal/decision';
  const statement = {
    ...{ agreementText: 'Phụ lục thử.', asOf: '2027-02-01T03:00:00.000Z', costs: [], interestAppliedVnd: 20_000 },
    ...{ interestVnd: 20_000, netProceedsVnd: 400_000, orderId: 1, orderItemId: 1, payoutAccount: null },
    ...{ previousProceedsVnd: 0, principalAppliedVnd: 210_000, receiptId: 1, receiptReference: 'FT1' },
    ...{ refundIds: [], remainingVnd: 0, signatureEvidenceIds: [], status: 'offered' as const },
    ...{ rule: 'documented_costs_principal_interest_surplus_v1' as const, surplusVnd: 170_000 },
  };
  const disposal = {
    ...{ proceedsVnd: 0, costsVnd: 0, principalAppliedVnd: 0, interestAppliedVnd: 0, interestVnd: 20_000 },
    ...{ repaymentsVnd: 0, remainingVnd: 230_000, surplusVnd: 0, surplusPaidVnd: 0, reconciliationRequired: false },
    ...{ entries: [], sales: [], evidence: [] },
  };
  const disposed = pawnOf({ ...QUOTED_PAWN, status: 'disposed', disposal, disposalStatement: statement });

  it('is agreed to with the signed copy and the account for the surplus', async () => {
    const { callsOf } = open(disposed, {
      ...fakeUploads(),
      [DECISION]: { body: { ...disposed, version: 3, disposalStatement: { ...statement, status: 'accepted' } } },
    });
    await chooseFiles(await screen.findByLabelText('Bản chụp phụ lục hiện tại đã ký'), 1);
    write('Ngân hàng nhận tiền', 'Vietcombank');
    write('Số tài khoản nhận tiền', '0000 000 000');
    write('Tên chủ tài khoản', 'AN NGUYEN');
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    await press('Đồng ý phụ lục thanh lý đã ký');
    expect(await screen.findByText('Phụ lục đã ký, chờ kiểm tra')).toBeInTheDocument();
    expect(callsOf(DECISION)).toEqual([
      {
        ...{ decision: 'accept', expectedVersion: 2, termsAccepted: true, costsAccepted: true },
        ...{ accrualAcknowledged: true, evidenceIds: [40] },
        payoutAccount: { bankName: 'Vietcombank', accountNumber: '0000000000', holderName: 'AN NGUYEN' },
      },
    ]);
  });

  it('says so when the shop refuses the decision', async () => {
    open(disposed, { [DECISION]: refusal(409, 'stale_version') });
    await screen.findByText('Phụ lục thanh lý đề xuất');
    write('Lý do rút / yêu cầu sửa', 'Sai số tiền');
    await press('Rút phụ lục hiện tại');
    expect(await screen.findByText(/^Chưa thể hoàn tất thao tác/)).toBeInTheDocument();
  });
});
