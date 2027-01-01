import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pawn, PawnRow } from '../src/features/pawn/utils/pawn';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin, submitAndWait } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T04:00:00.000Z';

const APPROVED_TERMS: NonNullable<Pawn['terms']> = {
  appraisalVnd: 2_000_000,
  principalVnd: 1_000_000,
  termDays: 30,
  contractText: 'Hợp đồng cầm cố tiêu chuẩn.',
  disposalAfterGrace: true,
  policyVersion: 2,
  policy: {
    calculation: 'compound_0_3_v2',
    cashFlowClock: 'elapsed_24h_periods',
    legalMode: 'approved',
    approvalType: 'owner_operational',
    dailyRateBasisPoints: 30,
    dayCount: 'completed_days',
    rounding: 'ceil',
    graceDays: 2,
    interestStopEvent: 'verified_repayment',
  },
};

const summaryOf = (values: Partial<PawnRow> = {}): PawnRow => ({
  id: 21,
  code: 'CC-000021',
  userId: 5,
  version: 3,
  status: 'in_custody',
  isOverdue: false,
  asset: {
    name: 'PG Strike Freedom',
    modelCode: 'BAN-PG-SF',
    version: 'Bản thường',
    assemblyState: 'assembled',
    boxCondition: 'Hộp đẹp',
    accessories: 'Đủ phụ kiện',
    defects: 'Không lỗi',
    repairHistory: 'Nguyên bản',
  },
  conditionCase: null,
  conditionCaseStatus: null,
  conditionCaseReviewNote: null,
  referenceProductId: 70,
  referenceCondition: 'preowned',
  productId: null,
  createdAt: AT,
  webQuote: {
    ruleVersion: '2026-10',
    referencePriceVnd: 2_000_000,
    amountVnd: 1_000_000,
    manualReview: null,
    legalReviewRequired: true,
  },
  terms: APPROVED_TERMS,
  contractReference: 'HD-2026-021',
  contractEvidenceIds: [202],
  custodyAt: AT,
  custodyReference: 'LG-2026-021',
  disbursedAt: null,
  dueAt: null,
  paidAt: null,
  handbackAt: null,
  disposedAt: null,
  disposalStatement: null,
  disposalSettledAt: null,
  extensionRequest: null,
  governance: { identityVerified: true, ownershipVerified: true, disputed: false },
  ...values,
});

const pawnOf = (values: Partial<Pawn> = {}): Pawn => ({
  ...summaryOf(),
  extensionRequest: null,
  customer: { id: 5, name: 'Huy Phạm', email: 'huy@shop.example', phone: '0900000005' },
  events: [{ id: 1, requestId: 21, actorUserId: 5, action: 'submitted', details: {}, createdAt: AT }],
  evidence: [
    {
      id: 201,
      originalName: 'unit.jpg',
      mimeType: 'image/jpeg',
      purpose: 'pawn',
      sizeBytes: 2048,
      sha256: 'abc',
      createdAt: AT,
    },
    {
      id: 202,
      originalName: 'signed.jpg',
      mimeType: 'image/jpeg',
      purpose: 'pawn',
      sizeBytes: 2048,
      sha256: 'def',
      createdAt: AT,
    },
  ],
  payments: [],
  balance: {
    asOf: AT,
    days: 0,
    interestVnd: 0,
    capped: false,
    collectedVnd: 0,
    remainingVnd: 0,
    principalOutstandingVnd: 0,
    interestOutstandingVnd: 0,
    availableCreditVnd: 0,
    surplusCreditVnd: 0,
    creditAppliedVnd: 0,
  },
  simulation: {
    rateDailyBasisPoints: 30,
    principalVnd: 1_000_000,
    days: 30,
    interestVnd: 90_000,
    owedVnd: 1_090_000,
  },
  redeemTransfer: null,
  disposal: null,
  refunds: [],
  ...values,
});

const openPawn = (
  pawn: Pawn,
  answers: Answers = {},
  { role = 'ADMIN', scopes = ['finance', 'compliance'] }: { role?: 'ADMIN' | 'STAFF'; scopes?: string[] } = {},
) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: { ...signedIn(role), scopes } }),
    'GET pawn/21': () => ({ body: pawn }),
    'GET condition-nodes': () => ({ body: [] }),
    ...answers,
  });
  const sentTo = (call: string) => calls.filter((made) => made.call === call);
  return { calls, sentTo, user: userEvent.setup(), ...openAdmin('/pawn/21') };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('pawn list and access', () => {
  it('lists pawn contracts and filters overdue records', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET pawn': () => ({
        body: [
          summaryOf(),
          summaryOf({
            id: 22,
            code: 'CC-000022',
            status: 'OVERDUE_REVIEW',
            isOverdue: true,
            asset: { ...summaryOf().asset, name: 'MGEX Strike Freedom' },
          }),
        ],
      }),
    });

    openAdmin('/pawn?attention=overdue&status=OVERDUE_REVIEW');
    expect(await screen.findByRole('link', { name: 'CC-000022' })).toHaveAttribute('href', '/pawn/22');
    expect(screen.queryByRole('link', { name: 'CC-000021' })).not.toBeInTheDocument();
  });

  it('redirects staff away from pawn pages', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('STAFF') }),
      'GET pawn': () => refusal(403, 'FORBIDDEN'),
      'GET orders': () => ({ body: { items: [], total: 0, page: 1, perPage: 20 } }),
      'GET orders/stats': () => ({
        body: {
          toConfirm: 0,
          processing: 0,
          shipping: 0,
          unpaidOrders: 0,
          receivableVnd: 0,
          cancellationRequests: 0,
        },
      }),
    });

    openAdmin('/pawn');
    expect(await screen.findByRole('heading', { name: 'Đơn hàng' })).toBeInTheDocument();
  });
});

describe('role and scope gating', () => {
  it('hides disbursement from admins without finance scope', async () => {
    openPawn(pawnOf(), {}, { scopes: [] });
    expect(await screen.findByText(/chỉ quản trị viên làm được/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xác nhận đã giải ngân' })).not.toBeInTheDocument();
  });

  it('allows disbursement for admins with finance scope', async () => {
    const finance = openPawn(
      pawnOf(),
      { 'POST pawn/21/disbursement': () => ({ body: pawnOf({ status: 'active', disbursedAt: AT }) }) },
      { scopes: ['finance'] },
    );

    const submit = await screen.findByRole('button', { name: 'Xác nhận đã giải ngân' });
    await finance.user.type(screen.getByLabelText(/Mã giao dịch ngân hàng/), 'FT-PAWN-2026-01');
    await finance.user.type(screen.getByLabelText(/Căn cứ đối chiếu/), 'Đã chuyển khoản giải ngân');
    await finance.user.click(screen.getByRole('checkbox', { name: /Tôi đã xác minh giao dịch hoàn tất/ }));
    await finance.user.click(submit);

    await waitFor(() => {
      expect(finance.sentTo('POST pawn/21/disbursement')).toHaveLength(1);
    });
    expect(finance.sentTo('POST pawn/21/disbursement')[0]?.body).toEqual({
      expectedVersion: 3,
      amountVnd: 1_000_000,
      externalReference: 'FT-PAWN-2026-01',
      details: 'Đã chuyển khoản giải ngân',
      moneyVerified: true,
    });
  });

  it('shows compliance governance actions only to admins with compliance scope', async () => {
    const overdue = pawnOf({
      status: 'OVERDUE_REVIEW',
      isOverdue: true,
      disbursedAt: AT,
      dueAt: AT,
    });
    const { sentTo, user } = openPawn(
      overdue,
      { 'POST pawn/21/actions': () => ({ body: overdue }) },
      { scopes: ['compliance'] },
    );

    await user.click(await screen.findByText('Ghi nhận hồ sơ kiểm soát'));
    await user.click(screen.getByRole('combobox', { name: /Thao tác kiểm soát/ }));
    await user.click(screen.getByRole('option', { name: 'Pháp chế duyệt xử lý quá hạn' }));
    await user.type(screen.getByLabelText(/Căn cứ \/ nội dung kiểm tra/), 'Đủ hồ sơ pháp lý và thông báo hợp lệ');
    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ kiểm soát' }));

    await waitFor(() => {
      expect(sentTo('POST pawn/21/actions')).toHaveLength(1);
    });
    expect(sentTo('POST pawn/21/actions')[0]?.body).toEqual({
      action: 'compliance_disposal',
      expectedVersion: 3,
      details: 'Đủ hồ sơ pháp lý và thông báo hợp lệ',
    });
  });
});

describe('credit refund idempotency', () => {
  it('reuses the same Idempotency-Key when retrying after a refusal', async () => {
    const repaid = pawnOf({
      status: 'repaid',
      disbursedAt: AT,
      paidAt: AT,
      balance: {
        asOf: AT,
        days: 10,
        interestVnd: 30_000,
        capped: false,
        collectedVnd: 1_100_000,
        remainingVnd: 0,
        principalOutstandingVnd: 0,
        interestOutstandingVnd: 0,
        availableCreditVnd: 0,
        surplusCreditVnd: 70_000,
        creditAppliedVnd: 30_000,
      },
    });
    const { sentTo, user } = openPawn(
      repaid,
      { 'POST pawn/21/credit-refund-request': () => refusal(409, 'REQUEST_KEY_REUSED') },
      { scopes: [] },
    );

    await user.click(await screen.findByRole('combobox', { name: /Ngân hàng nhận hoàn/ }));
    await user.click(screen.getByRole('option', { name: /Vietcombank/ }));
    await user.type(screen.getByLabelText(/Số tài khoản nhận hoàn/), '0123456789');
    await user.type(screen.getByLabelText(/Tên chủ tài khoản nhận hoàn/), 'PHAM HUY');
    await user.type(screen.getByLabelText(/Lý do hoàn tiền gia hạn dư/), 'Hoàn phần credit gia hạn còn dư');

    const submit = screen.getByRole('button', { name: 'Lập yêu cầu hoàn tiền gia hạn' });
    await user.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('đã được dùng cho một lần lưu khác');

    await user.click(submit);
    await waitFor(() => {
      expect(sentTo('POST pawn/21/credit-refund-request')).toHaveLength(2);
    });
    const [first, second] = sentTo('POST pawn/21/credit-refund-request');
    expect(first?.requestKey).toBeTruthy();
    expect(first?.requestKey).toBe(second?.requestKey);
    expect(first?.body).toEqual({
      amountVnd: 70_000,
      reason: 'Hoàn phần credit gia hạn còn dư',
      account: { bank: '970436', number: '0123456789', holder: 'PHAM HUY' },
    });
  });
});

describe('disposal lifecycle and surplus idempotency', () => {
  it('offers a disposal statement with uploaded cost evidence and publishes the disposed listing', async () => {
    const disposed = pawnOf({
      status: 'disposed',
      version: 8,
      disbursedAt: AT,
      disposedAt: AT,
      productId: 70,
      disposal: {
        proceedsVnd: 0,
        costsVnd: 0,
        repaymentsVnd: 0,
        surplusPaidVnd: 0,
        principalAppliedVnd: 0,
        interestAppliedVnd: 0,
        interestVnd: 90_000,
        remainingVnd: 1_090_000,
        surplusVnd: 0,
        reconciliationRequired: false,
        sales: [
          {
            orderItemId: 401,
            orderId: 900,
            receiptId: 12,
            receiptReference: 'FT-SALE-900',
            refundIds: [],
            netProceedsVnd: 1_400_000,
            recorded: false,
          },
        ],
        entries: [],
        evidence: [],
      },
    });
    const { sentTo, user } = openPawn(disposed, {
      'POST /api/v1/uploads': () => ({
        status: 201,
        body: {
          uploadId: 'u-cost',
          url: 'http://localhost/api/v1/admin/storage-cost',
          headers: { 'content-type': 'image/jpeg' },
          expiresAt: AT,
        },
      }),
      'PUT storage-cost': () => ({ status: 200, body: {} }),
      'POST /api/v1/uploads/u-cost/complete': () => ({ body: { id: 801 } }),
      'POST pawn/21/disposal/offer': () => ({ body: disposed }),
      'POST pawn/21/publish': () => ({ body: disposed }),
    });

    await user.click(await screen.findByRole('combobox', { name: /Đơn bán nguồn đã xác nhận thu/ }));
    await user.click(screen.getByRole('option', { name: /Đơn #900/ }));
    await user.click(screen.getByRole('button', { name: 'Thêm chi phí có chứng từ' }));
    await user.type(screen.getByLabelText(/Nội dung chi phí/), 'Phí vệ sinh mô hình');
    await user.type(screen.getByLabelText(/Chi phí thực tế/), '50000');
    const fileInput = screen.getByLabelText(/Chứng từ chi phí gốc/);
    fireEvent.change(fileInput, {
      target: { files: [new File(['img'], 'receipt.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => {
      expect(screen.getByText('receipt.jpg')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Lập phụ lục thanh lý' }));
    await waitFor(() => {
      expect(sentTo('POST pawn/21/disposal/offer')).toHaveLength(1);
    });
    expect(sentTo('POST pawn/21/disposal/offer')[0]?.body).toMatchObject({
      expectedVersion: 8,
      orderItemId: 401,
      costs: [{ description: 'Phí vệ sinh mô hình', amountVnd: 50_000, evidenceId: 801 }],
    });

    await user.click(screen.getByRole('checkbox', { name: /Đã kiểm tra tổ hợp nhập kho/ }));
    await user.click(screen.getByRole('button', { name: 'Đăng bán sản phẩm' }));
    await waitFor(() => {
      expect(sentTo('POST pawn/21/publish')).toHaveLength(1);
    });
    expect(sentTo('POST pawn/21/publish')[0]?.body).toEqual({
      expectedVersion: 8,
      actualPhotosVerified: true,
    });
  });

  it('requests disposal surplus with finance scope and keeps Idempotency-Key across retry', async () => {
    const withSurplus = pawnOf({
      status: 'disposed',
      version: 9,
      disbursedAt: AT,
      disposedAt: AT,
      disposal: {
        proceedsVnd: 1_400_000,
        costsVnd: 50_000,
        repaymentsVnd: 0,
        surplusPaidVnd: 0,
        principalAppliedVnd: 1_000_000,
        interestAppliedVnd: 90_000,
        interestVnd: 90_000,
        remainingVnd: 0,
        surplusVnd: 260_000,
        reconciliationRequired: false,
        sales: [],
        entries: [
          {
            id: 1,
            pawnContractId: 21,
            kind: 'sale',
            amountVnd: 1_400_000,
            costsVnd: 50_000,
            orderItemId: 401,
            externalReference: 'PL-2026-01',
            statement: {
              orderItemId: 401,
              orderId: 900,
              receiptId: 12,
              receiptReference: 'FT-SALE-900',
              refundIds: [],
              netProceedsVnd: 1_400_000,
              status: 'accepted',
              rule: 'documented_costs_principal_interest_surplus_v1',
              previousProceedsVnd: 0,
              costs: [],
              asOf: AT,
              interestVnd: 90_000,
              principalAppliedVnd: 1_000_000,
              interestAppliedVnd: 90_000,
              remainingVnd: 0,
              surplusVnd: 260_000,
              agreementText: 'Phụ lục đã ký',
              signatureEvidenceIds: [901],
              payoutAccount: { bankName: 'Vietcombank', accountNumber: '0123456789', holderName: 'PHAM HUY' },
            },
            createdAt: AT,
          },
        ],
        evidence: [],
      },
    });
    const { sentTo, user } = openPawn(
      withSurplus,
      { 'POST pawn/21/disposal/payment': () => refusal(409, 'PAWN_STATEMENT_STALE') },
      { scopes: ['finance'] },
    );

    await user.type(await screen.findByLabelText(/Lý do và căn cứ trả tiền dư/), 'Trả tiền dư theo phụ lục PL-2026-01');
    const submit = screen.getByRole('button', { name: 'Lập yêu cầu trả tiền dư' });
    await user.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Phụ lục thanh lý đã cũ');

    await user.click(submit);
    await waitFor(() => {
      expect(sentTo('POST pawn/21/disposal/payment')).toHaveLength(2);
    });
    const [first, second] = sentTo('POST pawn/21/disposal/payment');
    expect(first?.requestKey).toBeTruthy();
    expect(first?.requestKey).toBe(second?.requestKey);
    expect(first?.body).toEqual({
      kind: 'surplus',
      amountVnd: 260_000,
      reason: 'Trả tiền dư theo phụ lục PL-2026-01',
      account: { bank: 'Vietcombank', number: '0123456789', holder: 'PHAM HUY' },
    });
  });

  it('shows inline Vietnamese validation when submitting invalid quote days', async () => {
    const submitted = pawnOf({ status: 'submitted', terms: null, contractReference: null, custodyReference: null });
    const { sentTo, user } = openPawn(submitted);

    const daysInput = await screen.findByLabelText(/Thời hạn cầm \(ngày\)/);
    await user.clear(daysInput);
    await user.type(daysInput, '400');
    await user.click(screen.getByRole('button', { name: 'Gửi điều khoản cầm cố' }));

    expect(await screen.findByText('Từ 1 đến 365 ngày.')).toBeInTheDocument();
    expect(sentTo('POST pawn/21/actions')).toHaveLength(0);
  });

  it('rejects fractional quote days instead of silently truncating them', async () => {
    const submitted = pawnOf({ status: 'submitted', terms: null, contractReference: null, custodyReference: null });
    const { sentTo, user } = openPawn(submitted);

    const daysInput = await screen.findByLabelText(/Thời hạn cầm \(ngày\)/);
    await user.clear(daysInput);
    await user.type(daysInput, '30.5');
    await user.click(screen.getByRole('combobox', { name: /Thỏa thuận xử lý tài sản sau ân hạn/ }));
    await user.click(screen.getByRole('option', { name: /Khách đồng ý/ }));
    await user.type(screen.getByLabelText(/Nội dung hợp đồng/), 'Điều khoản tiêu chuẩn');
    await user.click(screen.getByRole('button', { name: 'Gửi điều khoản cầm cố' }));

    expect(await screen.findByText('Nhập số nguyên từ 1 đến 365 ngày.')).toBeInTheDocument();
    await waitFor(() => {
      expect(daysInput).toHaveFocus();
    });
    expect(sentTo('POST pawn/21/actions')).toHaveLength(0);
  });

  it('keeps uploaded cost evidence attached to its row when an earlier cost row is removed', async () => {
    const disposed = pawnOf({
      status: 'disposed',
      version: 8,
      disbursedAt: AT,
      disposedAt: AT,
      disposal: {
        proceedsVnd: 0,
        costsVnd: 0,
        repaymentsVnd: 0,
        surplusPaidVnd: 0,
        principalAppliedVnd: 0,
        interestAppliedVnd: 0,
        interestVnd: 90_000,
        remainingVnd: 1_090_000,
        surplusVnd: 0,
        reconciliationRequired: false,
        sales: [
          {
            orderItemId: 401,
            orderId: 900,
            receiptId: 12,
            receiptReference: 'FT-SALE-900',
            refundIds: [],
            netProceedsVnd: 1_400_000,
            recorded: false,
          },
        ],
        entries: [],
        evidence: [],
      },
    });
    const { user } = openPawn(disposed, {
      'POST /api/v1/uploads': () => ({
        status: 201,
        body: {
          uploadId: 'u-cost',
          url: 'http://localhost/api/v1/admin/storage-cost',
          headers: { 'content-type': 'image/jpeg' },
          expiresAt: AT,
        },
      }),
      'PUT storage-cost': () => ({ status: 200, body: {} }),
      'POST /api/v1/uploads/u-cost/complete': () => ({ body: { id: 801 } }),
    });
    const baseFetch = globalThis.fetch;
    let resolveComplete: (() => void) | undefined;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes('/uploads/u-cost/complete')) {
        await new Promise<void>((resolve) => {
          resolveComplete = resolve;
        });
      }
      return baseFetch(input, init);
    });

    await user.click(await screen.findByRole('button', { name: 'Thêm chi phí có chứng từ' }));
    await user.click(screen.getByRole('button', { name: 'Thêm chi phí có chứng từ' }));
    const fileInputs = screen.getAllByLabelText(/Chứng từ chi phí gốc/);
    fireEvent.change(fileInputs[1]!, {
      target: { files: [new File(['img'], 'second-receipt.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => {
      expect(resolveComplete).toBeDefined();
    });
    await user.click(screen.getAllByRole('button', { name: 'Bỏ chi phí này' })[0]!);
    resolveComplete?.();

    expect(await screen.findByText('second-receipt.jpg')).toBeInTheDocument();
  });

  it('retries condition-node loading, clears stale model search results, and marks only the clicked decision button busy', async () => {
    const pending = pawnOf({
      status: 'submitted',
      terms: null,
      conditionCaseStatus: 'pending',
      conditionCase: {
        modelFamilyId: 8,
        itemTypeKey: 'preowned',
        conditionNodeIds: [],
        labels: ['Hộp móp'],
        otherCondition: '',
        productId: null,
        salePriceVnd: null,
        approvedAt: null,
        capturedAt: AT,
      },
    });
    let nodeCalls = 0;
    let familyCalls = 0;
    const { user } = openPawn(pending, {
      'GET condition-nodes': () => {
        nodeCalls += 1;
        return nodeCalls === 1
          ? refusal(500, 'INTERNAL')
          : {
              body: [
                {
                  id: 1,
                  parentId: null,
                  key: 'box',
                  label: 'Tình trạng hộp',
                  itemTypes: ['preowned'],
                  isMultiSelect: false,
                  isActive: true,
                  sortOrder: 1,
                },
              ],
            };
      },
      'GET /api/v1/model-families': () => {
        familyCalls += 1;
        return familyCalls === 1
          ? { body: [{ id: 10, name: 'PG Strike', brandName: 'Bandai', modelCode: 'PG-01', scale: '1/60' }] }
          : refusal(500, 'INTERNAL');
      },
      'POST pawn/21/condition-case': () => ({ body: pending }),
    });
    const baseFetch = globalThis.fetch;
    let finishReject: (() => void) | undefined;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes('/pawn/21/condition-case')) {
        await new Promise<void>((resolve) => {
          finishReject = resolve;
        });
      }
      return baseFetch(input, init);
    });

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    await user.click(retry);
    expect(await screen.findByText('Tình trạng hộp')).toBeInTheDocument();

    const search = screen.getByLabelText('Mẫu trong danh mục');
    await user.type(search, 'PG');
    expect(await screen.findByRole('button', { name: /PG Strike/ })).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'Zaku');
    expect(screen.queryByRole('button', { name: /PG Strike/ })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Ghi chú duyệt tổ hợp/), 'Ảnh chưa đủ rõ');
    const approve = screen.getByRole('button', { name: 'Duyệt tổ hợp & giá S' });
    const reject = screen.getByRole('button', { name: 'Từ chối tổ hợp' });
    const clicking = user.click(reject);
    await waitFor(() => {
      expect(reject).toHaveAttribute('aria-busy', 'true');
    });
    expect(approve).not.toHaveAttribute('aria-busy', 'true');
    finishReject?.();
    await clicking;
  });

  it('blocks Enter submission while governance or disposal uploads are in flight', async () => {
    const disposed = pawnOf({
      status: 'disposed',
      version: 8,
      disbursedAt: AT,
      disposedAt: AT,
      disposal: {
        proceedsVnd: 0,
        costsVnd: 0,
        repaymentsVnd: 0,
        surplusPaidVnd: 0,
        principalAppliedVnd: 0,
        interestAppliedVnd: 0,
        interestVnd: 90_000,
        remainingVnd: 1_090_000,
        surplusVnd: 0,
        reconciliationRequired: false,
        sales: [
          {
            orderItemId: 401,
            orderId: 900,
            receiptId: 12,
            receiptReference: 'FT-SALE-900',
            refundIds: [],
            netProceedsVnd: 1_400_000,
            recorded: false,
          },
        ],
        entries: [],
        evidence: [],
      },
    });
    let uploadIndex = 0;
    const resolvers: (() => void)[] = [];
    const { sentTo, user } = openPawn(
      disposed,
      {
        'POST /api/v1/uploads': () => {
          uploadIndex += 1;
          return {
            status: 201,
            body: {
              uploadId: `u-${uploadIndex}`,
              url: `http://localhost/api/v1/admin/storage-${uploadIndex}`,
              headers: { 'content-type': 'image/jpeg' },
              expiresAt: AT,
            },
          };
        },
        'PUT storage-1': () => ({ status: 200, body: {} }),
        'PUT storage-2': () => ({ status: 200, body: {} }),
        'PUT storage-3': () => ({ status: 200, body: {} }),
        'PUT storage-4': () => ({ status: 200, body: {} }),
        'POST /api/v1/uploads/u-1/complete': () => ({ body: { id: 801 } }),
        'POST /api/v1/uploads/u-2/complete': () => ({ body: { id: 802 } }),
        'POST /api/v1/uploads/u-3/complete': () => ({ body: { id: 803 } }),
        'POST /api/v1/uploads/u-4/complete': () => ({ body: { id: 804 } }),
        'POST pawn/21/actions': () => ({ body: disposed }),
        'POST pawn/21/disposal/offer': () => ({ body: disposed }),
      },
      { scopes: ['compliance', 'finance'] },
    );
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.endsWith('/u-2/complete') || url.endsWith('/u-4/complete')) {
        await new Promise<void>((resolve) => {
          resolvers.push(resolve);
        });
      }
      return baseFetch(input, init);
    });

    await user.click(await screen.findByText('Ghi nhận hồ sơ kiểm soát'));
    await user.click(screen.getByRole('checkbox', { name: /Đã hoàn tất chuyển quyền sở hữu/ }));
    const govNotes = screen.getByLabelText(/Căn cứ \/ nội dung kiểm tra/);
    await user.type(govNotes, 'Hồ sơ chuyển quyền');
    const documents = screen.getByLabelText(/Giấy tờ và bằng chứng riêng tư/);
    await user.upload(documents, new File(['img'], 'first.jpg', { type: 'image/jpeg' }));
    await screen.findByText('first.jpg');
    fireEvent.change(documents, {
      target: { files: [new File(['img'], 'title.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => {
      expect(resolvers).toHaveLength(1);
    });
    await submitAndWait(govNotes.closest('form')!);
    expect(sentTo('POST pawn/21/actions')).toHaveLength(0);
    const action = screen.getByRole('combobox', { name: /Thao tác kiểm soát/ });
    expect(action).toBeDisabled();
    resolvers[0]?.();
    expect(await screen.findByText('title.jpg')).toBeInTheDocument();
    expect(action).toBeEnabled();
    fireEvent.submit(govNotes.closest('form')!);
    expect(action).toBeDisabled();
    await screen.findByText('Đã lưu hồ sơ kiểm soát.');
    expect(sentTo('POST pawn/21/actions')[0]?.body).toMatchObject({ evidenceIds: [801, 802] });

    await user.click(screen.getByRole('combobox', { name: /Đơn bán nguồn đã xác nhận thu/ }));
    await user.click(screen.getByRole('option', { name: /Đơn #900/ }));
    await user.click(screen.getByRole('button', { name: 'Thêm chi phí có chứng từ' }));
    const costInput = screen.getByLabelText(/Nội dung chi phí/);
    await user.type(costInput, 'Vệ sinh');
    await user.type(screen.getByLabelText(/Chi phí thực tế/), '50000');
    const receipt = screen.getByLabelText(/Chứng từ chi phí gốc/);
    await user.upload(receipt, new File(['img'], 'original.jpg', { type: 'image/jpeg' }));
    await screen.findByText('original.jpg');
    fireEvent.change(receipt, {
      target: { files: [new File(['img'], 'cost.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => {
      expect(resolvers).toHaveLength(2);
    });
    await submitAndWait(costInput.closest('form')!);
    expect(sentTo('POST pawn/21/disposal/offer')).toHaveLength(0);
    resolvers[1]?.();
    expect(await screen.findByText('cost.jpg')).toBeInTheDocument();
    await submitAndWait(costInput.closest('form')!);
    expect(sentTo('POST pawn/21/disposal/offer')[0]?.body).toMatchObject({ costs: [{ evidenceId: 804 }] });
  });

  it('keeps pawn disbursement busy until revalidation completes and blocks Enter when prerequisites are unmet', async () => {
    const inCustody = pawnOf({
      status: 'in_custody',
      version: 4,
      custodyAt: AT,
      disbursedAt: null,
    });
    let pawnLoads = 0;
    let releaseReload: (() => void) | undefined;
    const { sentTo, user } = openPawn(
      inCustody,
      { 'POST pawn/21/disbursement': () => ({ body: inCustody }) },
      { scopes: ['finance'] },
    );
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.endsWith('/pawn/21')) {
        pawnLoads += 1;
        if (pawnLoads === 2) {
          await new Promise<void>((resolve) => {
            releaseReload = resolve;
          });
        }
      }
      return baseFetch(input, init);
    });

    const refInput = await screen.findByLabelText(/Mã giao dịch ngân hàng/);
    await user.type(refInput, 'FT-PAWN-2026-01');
    await user.type(screen.getByLabelText(/Căn cứ đối chiếu/), 'Đã giải ngân cho khách');
    await user.click(screen.getByRole('checkbox', { name: /Tôi đã xác minh giao dịch hoàn tất/ }));
    const submit = screen.getByRole('button', { name: 'Xác nhận đã giải ngân' });
    await user.click(submit);

    await waitFor(() => {
      expect(releaseReload).toBeDefined();
    });
    expect(submit).toHaveAttribute('aria-busy', 'true');
    expect(submit).toBeDisabled();
    await submitAndWait(refInput.closest('form')!);
    expect(sentTo('POST pawn/21/disbursement')).toHaveLength(1);

    releaseReload?.();
    await waitFor(() => {
      expect(submit).not.toHaveAttribute('aria-busy', 'true');
    });
  });

  it('blocks Enter submission on receive-asset when documents are not verified', async () => {
    const confirmed = pawnOf({
      status: 'contract_confirmed',
      version: 3,
      governance: {
        identityVerified: false,
        ownershipVerified: false,
        disputed: false,
      },
    });
    const { sentTo, user } = openPawn(confirmed, { 'POST pawn/21/actions': () => ({ body: confirmed }) });

    const custodyInput = await screen.findByLabelText(/Mã biên nhận lưu giữ/);
    await user.type(custodyInput, 'CUSTODY-01');
    await user.type(screen.getByLabelText(/Ghi chú kiểm tra khi nhận tài sản/), 'Nguyên seal');
    await user.click(screen.getByRole('checkbox', { name: /niêm phong tài sản/ }));
    await user.click(screen.getByRole('checkbox', { name: /khớp với hợp đồng/ }));
    await submitAndWait(custodyInput.closest('form')!);

    expect(sentTo('POST pawn/21/actions')).toHaveLength(0);
  });
});
