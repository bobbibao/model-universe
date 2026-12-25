import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Buyback, BuybackRow } from '../src/features/buyback/utils/buyback';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T04:00:00.000Z';

const summaryOf = (values: Partial<BuybackRow> = {}): BuybackRow => ({
  id: 12,
  code: 'BB-000012',
  userId: 3,
  version: 2,
  status: 'submitted',
  asset: {
    name: 'MG RX-78-2 Ver.Ka',
    modelCode: 'BAN-12345',
    version: 'Bản thường',
    assemblyState: 'unassembled',
    boxCondition: 'Nguyên seal',
    accessories: 'Đủ phụ kiện',
    defects: 'Không lỗi',
    repairHistory: 'Nguyên bản',
  },
  conditionCase: null,
  conditionCaseStatus: null,
  conditionCaseReviewNote: null,
  referenceProductId: 50,
  referenceCondition: 'new',
  productId: null,
  createdAt: AT,
  declaredIssues: [],
  estimate: {
    ruleVersion: '2026-10',
    referencePriceVnd: 1_500_000,
    baseDeductionVnd: 255_000,
    issueCount: 0,
    deductionPerIssueVnd: 0,
    issueDeductionVnd: 0,
    estimateVnd: 1_245_000,
    manualReview: null,
  },
  inspectedIssues: null,
  comparison: null,
  evidenceRequest: null,
  reviewRequest: null,
  preliminaryOffer: null,
  finalOffer: null,
  inboundReference: null,
  inspection: null,
  policyVersion: 1,
  ownershipTransferredAt: null,
  returnTerms: null,
  tradeProductId: null,
  tradeQuote: null,
  ...values,
});

const buybackOf = (values: Partial<Buyback> = {}): Buyback => ({
  ...summaryOf(),
  customer: { id: 3, name: 'Minh Lê', email: 'minh@shop.example', phone: '0900000003' },
  events: [{ id: 1, requestId: 12, actorUserId: 3, action: 'submitted', details: {}, createdAt: AT }],
  evidence: [
    {
      id: 101,
      originalName: 'front.jpg',
      mimeType: 'image/jpeg',
      purpose: 'buyback',
      sizeBytes: 1024,
      sha256: 'abc',
      createdAt: AT,
    },
  ],
  inspectionEvidence: [],
  payout: null,
  referenceProduct: { id: 50, name: 'MG RX-78-2 Ver.Ka', sku: 'MG-RX78', priceVnd: 1_500_000 },
  tradeProduct: null,
  differenceTransfer: null,
  review: null,
  listing: null,
  ...values,
});

const openBuyback = (
  buyback: Buyback,
  answers: Answers = {},
  { role = 'ADMIN', scopes = [] }: { role?: 'ADMIN' | 'STAFF'; scopes?: string[] } = {},
) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: { ...signedIn(role), scopes } }),
    'GET buyback/12': () => ({ body: buyback }),
    'GET condition-nodes': () => ({ body: [] }),
    ...answers,
  });
  const sentTo = (call: string) => calls.filter((made) => made.call === call);
  return { calls, sentTo, user: userEvent.setup(), ...openAdmin('/buyback/12') };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buyback list and access', () => {
  it('lists buyback and trade requests and filters by status and kind', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET buyback': () => ({
        body: [
          summaryOf(),
          summaryOf({
            id: 13,
            code: 'BB-000013',
            status: 'awaiting_payout',
            tradeProductId: 99,
            asset: { ...summaryOf().asset, name: 'PG Unleashed RX-78-2' },
            finalOffer: { amountVnd: 3_200_000, details: 'Đủ hộp', basis: 'manual' },
          }),
        ],
      }),
    });

    openAdmin('/buyback?kind=trade&status=awaiting_payout');
    expect(await screen.findByRole('link', { name: 'BB-000013' })).toHaveAttribute('href', '/buyback/13');
    expect(screen.getByText('Trade')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'BB-000012' })).not.toBeInTheDocument();
  });

  it('shows as many requests as fit in the window, and the next page in the address', async () => {
    const rows = Array.from({ length: 12 }, (_, index) => summaryOf({ id: index + 1, code: `BB-${index + 1}` }));
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET buyback': () => ({ body: rows }),
      'POST agent/server/threads/search': () => ({ body: [] }),
    });
    const { address } = openAdmin('/buyback');
    const user = userEvent.setup();
    expect(await screen.findByRole('link', { name: 'BB-9' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'BB-10' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trang 2' }));
    expect(await screen.findByRole('link', { name: 'BB-10' })).toBeInTheDocument();
    expect(address()).toBe('/buyback?page=2');
  });

  it('redirects staff away from buyback pages', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('STAFF') }),
      'GET buyback': () => refusal(403, 'FORBIDDEN'),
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

    openAdmin('/buyback');
    expect(await screen.findByRole('heading', { name: 'Đơn hàng' })).toBeInTheDocument();
  });
});

describe('condition case and preliminary offer', () => {
  it('blocks preliminary offer while condition case is pending and submits condition-case approval', async () => {
    const pending = buybackOf({
      conditionCaseStatus: 'pending',
      conditionCase: {
        modelFamilyId: 8,
        itemTypeKey: 'preowned',
        conditionNodeIds: [],
        labels: ['Hộp móp'],
        otherCondition: 'Thiếu 1 thanh kiếm',
        productId: null,
        salePriceVnd: null,
        approvedAt: null,
        capturedAt: AT,
      },
    });
    const { sentTo, user } = openBuyback(pending, {
      'POST buyback/12/condition-case': () => ({ body: pending }),
    });

    expect(await screen.findByRole('button', { name: 'Gửi giá sơ bộ' })).toBeDisabled();
    await user.type(screen.getByLabelText(/Giá bán thực S cho tổ hợp mới/), '1200000');
    await user.type(screen.getByLabelText(/Ghi chú duyệt tổ hợp/), 'Khớp mẫu 2hand thiếu phụ kiện');
    await user.click(screen.getByRole('button', { name: 'Duyệt tổ hợp & giá S' }));

    await waitFor(() => {
      expect(sentTo('POST buyback/12/condition-case')).toHaveLength(1);
    });
    expect(sentTo('POST buyback/12/condition-case')[0]?.body).toEqual({
      action: 'approve',
      expectedVersion: 2,
      details: 'Khớp mẫu 2hand thiếu phụ kiện',
      modelFamilyId: 8,
      itemTypeKey: 'preowned',
      conditionNodeIds: [],
      salePriceVnd: 1_200_000,
    });
  });

  it('sends preliminary offer and displays server refusal', async () => {
    const { sentTo, user } = openBuyback(buybackOf(), {
      'POST buyback/12/actions': () => refusal(400, 'MANUAL_PRICE_REQUIRED'),
    });

    await user.type(await screen.findByLabelText(/Chi tiết báo giá sơ bộ/), 'Áp công thức chuẩn');
    await user.click(screen.getByRole('button', { name: 'Gửi giá sơ bộ' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Yêu cầu này cần quản trị viên nhập giá thủ công.');
    expect(sentTo('POST buyback/12/actions')[0]?.body).toEqual({
      action: 'preliminary_offer',
      expectedVersion: 2,
      details: 'Áp công thức chuẩn',
    });
  });
});

describe('inspection, final offer, trade refund, settlement and return', () => {
  it('verifies unit receipt and submits final offer with uploaded inspection media', async () => {
    const inspecting = buybackOf({ status: 'inspecting', version: 4 });
    const uploadPut = vi.fn();
    const { sentTo, user } = openBuyback(inspecting, {
      'POST /api/v1/uploads': () => ({
        status: 201,
        body: {
          uploadId: 'u-1',
          url: 'http://localhost/api/v1/admin/storage-put',
          headers: { 'content-type': 'video/mp4' },
          expiresAt: AT,
        },
      }),
      'PUT storage-put': () => {
        uploadPut();
        return { status: 200, body: {} };
      },
      'POST /api/v1/uploads/u-1/complete': () => ({ body: { id: 555 } }),
      'POST buyback/12/actions': () => ({ body: inspecting }),
    });

    const input = await screen.findByLabelText(/Video mở kiện và ảnh kiểm hàng/);
    const video = new File(['abc'], 'unbox.mp4', { type: 'video/mp4' });
    fireEvent.change(input, { target: { files: [video] } });
    await waitFor(() => {
      expect(screen.getByText(/Đã có 1 tệp kiểm hàng/)).toBeInTheDocument();
    });
    expect(uploadPut).toHaveBeenCalledTimes(1);

    await user.type(screen.getByLabelText(/Giá chốt thủ công/), '1100000');
    await user.type(screen.getByLabelText(/Ghi chú kiểm hàng và lý do giá chốt/), 'Đã quay video mở hộp, đủ part');
    await user.click(screen.getByRole('button', { name: 'Gửi giá chốt' }));

    await waitFor(() => {
      expect(sentTo('POST buyback/12/actions')).toHaveLength(1);
    });
    expect(sentTo('POST buyback/12/actions')[0]?.body).toEqual({
      action: 'final_offer',
      expectedVersion: 4,
      amountVnd: 1_100_000,
      details: 'Đã quay video mở hộp, đủ part',
      inspectedIssues: [],
      conditionMatchesApproved: false,
      inspectionEvidenceIds: [555],
      seriousDamage: false,
    });
  });

  it('shows trade refund approval only when shop owes customer a negative difference', async () => {
    const trade = buybackOf({
      status: 'awaiting_acceptance',
      version: 5,
      tradeProductId: 88,
      tradeProduct: { id: 88, name: 'HG Aerial', sku: 'HG-AERIAL', priceVnd: 450_000, stock: 2 },
      tradeQuote: {
        revision: 1,
        productId: 88,
        itemPriceVnd: 450_000,
        buybackVnd: 950_000,
        differenceVnd: -500_000,
        status: 'ready',
        refundApprovedByUserId: null,
      },
    });
    const { sentTo, user } = openBuyback(trade, {
      'POST buyback/12/actions': () => ({ body: trade }),
    });

    await user.click(await screen.findByRole('button', { name: 'Duyệt khoản shop trả lại' }));
    await waitFor(() => {
      expect(sentTo('POST buyback/12/actions')).toHaveLength(1);
    });
    expect(sentTo('POST buyback/12/actions')[0]?.body).toEqual({
      action: 'approve_trade_refund',
      expectedVersion: 5,
    });
  });

  it('settles an even trade with 0 VND and shows refusal on reused reference', async () => {
    const evenTrade = buybackOf({
      status: 'awaiting_payout',
      version: 6,
      tradeProductId: 88,
      tradeQuote: {
        revision: 1,
        productId: 88,
        itemPriceVnd: 950_000,
        buybackVnd: 950_000,
        differenceVnd: 0,
        status: 'accepted',
        refundApprovedByUserId: null,
      },
    });
    const { sentTo, user } = openBuyback(evenTrade, {
      'POST buyback/12/payout': () => refusal(409, 'PAYMENT_REFERENCE_REUSED'),
    });

    await user.type(await screen.findByLabelText(/Mã biên nhận bàn giao/), 'HANDOVER-2026-001');
    await user.type(screen.getByLabelText(/Ghi chú đối soát/), 'Hai bên đã đổi trực tiếp tại quầy');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Xác nhận bàn giao đổi hàng' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('đã được ghi nhận cho một khoản khác');
    expect(sentTo('POST buyback/12/payout')[0]?.body).toEqual({
      expectedVersion: 6,
      amountVnd: 0,
      externalReference: 'HANDOVER-2026-001',
      details: 'Hai bên đã đổi trực tiếp tại quầy',
      moneyVerified: true,
    });
  });

  it('dispatches a returned unit after customer accepts return terms', async () => {
    const returning = buybackOf({
      status: 'returning',
      version: 7,
      returnTerms: { details: 'Khách chịu phí gửi trả', accepted: true, tracking: null },
    });
    const { sentTo, user } = openBuyback(returning, {
      'POST buyback/12/actions': () => ({ body: returning }),
    });

    await user.type(await screen.findByLabelText(/Mã vận đơn \/ biên nhận gửi trả/), 'GHTK-RET-999');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Xác nhận đã gửi trả' }));

    await waitFor(() => {
      expect(sentTo('POST buyback/12/actions')).toHaveLength(1);
    });
    expect(sentTo('POST buyback/12/actions')[0]?.body).toEqual({
      action: 'return_dispatched',
      expectedVersion: 7,
      inboundReference: 'GHTK-RET-999',
      handoverVerified: true,
    });
  });
});

describe('completed QC, intake and publish', () => {
  it('submits QC, draft intake and publish actions', async () => {
    const completed = buybackOf({
      status: 'completed',
      version: 9,
      review: {
        id: 1,
        buybackRequestId: 12,
        productId: 50,
        checks: {
          QC01: true,
          QC02: true,
          QC03: true,
          QC04: true,
          QC05: true,
          QC06: true,
          QC07: true,
          QC08: true,
          QC09: true,
          QC10: true,
          QC11: true,
          QC12: true,
          QC13: true,
          QC14: true,
          QC15: true,
          QC16: true,
        },
        failed: [],
        result: 'passed',
        notes: 'Đạt toàn bộ 16 mục',
        reviewerUserId: 7,
        reviewedAt: AT,
        listingDigest: 'digest-1',
        invalidatedAt: null,
        invalidatedReason: null,
      },
      listing: { id: 50, sku: 'MG-RX78', isArchived: true, stock: 1 },
    });
    const { sentTo, user } = openBuyback(completed, {
      'POST buyback/12/publish': () => ({ body: completed }),
    });

    expect(await screen.findByRole('checkbox', { name: /QC01/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /QC03/ })).not.toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Đăng bán' }));
    await waitFor(() => {
      expect(sentTo('POST buyback/12/publish')).toHaveLength(1);
    });
    expect(sentTo('POST buyback/12/publish')[0]?.body).toEqual({ expectedVersion: 9 });
  });
});
