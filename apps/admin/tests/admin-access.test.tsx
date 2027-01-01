import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Buyback } from '../src/features/buyback/utils/buyback';
import type { Hold } from '../src/features/holds/utils/hold';
import { product, row } from './catalog-fixtures';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { orderOf, refundOf, refundPage, returnOf } from './order-fixtures';
import { openAdmin } from './render-admin';
import { deliveryOf, storedPlan, waybillOf } from './shipping-fixtures';

const AT = '2026-12-24T03:00:00.000Z';

const holdOf = (): Hold => ({
  ...{ id: 5, customerUserId: 1, productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp', quantity: 1 },
  ...{ unitPriceVnd: 1_000_000, originalMerchandiseVnd: 1_000_000, discountVnd: 0, totalVnd: 1_000_000 },
  ...{ paidVnd: 200_000, remainingVnd: 800_000, minimumInitialVnd: 200_000, paymentState: 'HOLD_ACTIVE' },
  ...{ status: 'holding', startedAt: AT, expiresAt: AT, extensionDays: 0, isStockHeld: true, deliveryMethod: null },
  ...{ recipient: null, orderId: null, ruleVersion: '2026-01', policyVersion: 1, acceptedTerms: null },
  ...{ couponCode: null, benefitSnapshot: null, depositTransferredVnd: 0, depositTransferredAt: null },
  ...{ needsReconciliation: false, isDisputed: false, isPaymentReversed: false, snapshot: {}, createdAt: AT },
  customer: { name: 'An Nguyễn', email: 'an@shop.example', phone: '0900000001' },
  events: [{ id: 1, action: 'requested', reason: null, createdAt: AT }],
  money: {
    ...{ unallocatedVnd: 0, refundedVnd: 0, forfeitedVnd: 0, unresolvedDepositVnd: 200_000 },
    ...{ evidence: [], refunds: [], payments: [] },
  },
});

const buybackOf = (values: Partial<Buyback> = {}): Buyback => ({
  ...{ id: 12, code: 'BB-000012', userId: 3, version: 2, status: 'submitted' },
  asset: {
    ...{ name: 'MG RX-78-2 Ver.Ka', modelCode: 'BAN-12345', version: 'Bản thường', assemblyState: 'unassembled' },
    ...{ boxCondition: 'Nguyên seal', accessories: 'Đủ phụ kiện', defects: 'Không lỗi', repairHistory: 'Nguyên bản' },
  },
  ...{ conditionCase: null, conditionCaseStatus: null, conditionCaseReviewNote: null },
  ...{ referenceProductId: 50, referenceCondition: 'new', productId: null, createdAt: AT, declaredIssues: [] },
  estimate: {
    ...{ ruleVersion: '2026-10', referencePriceVnd: 1_500_000, baseDeductionVnd: 255_000, issueCount: 0 },
    ...{ deductionPerIssueVnd: 0, issueDeductionVnd: 0, estimateVnd: 1_245_000, manualReview: null },
  },
  ...{ inspectedIssues: null, comparison: null, evidenceRequest: null, reviewRequest: null },
  ...{ preliminaryOffer: null, finalOffer: null, inboundReference: null, inspection: null, policyVersion: 1 },
  ...{ ownershipTransferredAt: null, returnTerms: null, tradeProductId: null, tradeQuote: null },
  customer: { id: 3, name: 'Minh Lê', email: 'minh@shop.example', phone: '0900000003' },
  events: [{ id: 1, requestId: 12, actorUserId: 3, action: 'submitted', details: {}, createdAt: AT }],
  evidence: [],
  inspectionEvidence: [],
  payout: null,
  referenceProduct: { id: 50, name: 'MG RX-78-2 Ver.Ka', sku: 'MG-RX78', priceVnd: 1_500_000 },
  tradeProduct: null,
  differenceTransfer: null,
  review: null,
  listing: null,
  ...values,
});

const hasStatus = (text: string): boolean =>
  screen.queryAllByRole('status').some((node) => node.textContent.includes(text));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('keyboard and focus accessibility across daily staff workflows', () => {
  it('traps Tab focus inside the mobile navigation drawer and restores focus on Escape', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET orders': () => ({ body: { items: [], page: 1, perPage: 20, total: 0 } }),
      'GET orders/stats': () => ({
        body: { toConfirm: 0, processing: 0, shipping: 0, receivableVnd: 0, unpaidOrders: 0, cancellationRequests: 0 },
      }),
    });
    const user = userEvent.setup();
    openAdmin('/orders');

    const opener = await screen.findByRole('button', { name: 'Mở điều hướng' });
    opener.focus();
    await user.keyboard('{Enter}');

    const dialog = await screen.findByRole('dialog', { name: 'Điều hướng nhân viên' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const closeButton = within(dialog).getByRole('button', { name: 'Đóng menu' });
    expect(closeButton).toHaveFocus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(closeButton);

    await user.keyboard('{Tab}');
    expect(closeButton).toHaveFocus();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Điều hướng nhân viên' })).not.toBeInTheDocument();
    });
    expect(opener).toHaveFocus();
  });

  it('accepting an order announces the result and rescues focus when the button disappears', async () => {
    let isConfirmed = false;
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET orders/21': () => ({ body: orderOf({ confirmedAt: isConfirmed ? AT : null }) }),
      'GET orders/21/shipments': () => ({ body: deliveryOf() }),
      'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
      'POST orders/confirm': () => {
        isConfirmed = true;
        return { body: { confirmed: [21], refused: [] } };
      },
    });
    const user = userEvent.setup();
    openAdmin('/orders/21');

    const confirmButton = await screen.findByRole('button', { name: 'Xác nhận đơn' });
    await user.click(confirmButton);

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Xác nhận đơn' })).not.toBeInTheDocument();
    });
    expect(hasStatus('Đã xác nhận đơn.')).toBe(true);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Xử lý đơn' })).toHaveFocus();
    });
  });

  it('booking a courier announces quotes and rescues focus after waybill creation', async () => {
    let isBooked = false;
    const singleParcelPlan = storedPlan({
      plan: { ...storedPlan().plan, parcels: [storedPlan().plan.parcels[0]!] },
    });
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET orders/21': () => ({ body: orderOf({ confirmedAt: AT }) }),
      'GET orders/21/shipments': () => ({
        body: isBooked
          ? deliveryOf({ plan: singleParcelPlan, shipments: [waybillOf({ parcelCount: 1 })] })
          : deliveryOf({ plan: singleParcelPlan }),
      }),
      'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
      'POST orders/21/shipments/quote': () => ({
        body: [{ carrierId: 2, carrierName: 'GHN', feeVnd: 30_000, estimatedDelivery: '2 ngày' }],
      }),
      'POST orders/21/shipments': () => {
        isBooked = true;
        return { body: waybillOf({ parcelCount: 1 }) };
      },
    });
    const user = userEvent.setup();
    openAdmin('/orders/21');

    await user.click(await screen.findByText('Kiện 1: đo lại hoặc chọn hãng khác'));
    await user.click(screen.getByRole('button', { name: 'So sánh phí' }));
    await waitFor(() => {
      expect(hasStatus('Đã tìm thấy 1 báo giá vận chuyển.')).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'Tạo vận đơn cho kiện này' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Tạo vận đơn cho kiện này' })).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Giao hàng' })).toHaveFocus();
    });
  });

  it('printing labels announces selection count and rescues focus when the queue remounts', async () => {
    let printedAt: string | null = null;
    vi.stubGlobal('open', () => ({ location: { href: '' }, close: vi.fn() }));
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET shipping/print-queue': () => ({
        body: {
          labels: printedAt
            ? []
            : [
                {
                  ...{ shipmentId: 31, orderId: 21, orderCode: 'MU21', parcelIndex: 1, parcelCount: 1 },
                  ...{ cartonCode: 'VUA', recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử' },
                  ...{ carrierName: 'GHN', carrierCode: 'GHN1', trackingNumber: 'GHN1', mode: 'simulate' },
                  ...{ items: [{ name: 'HG Aerial', quantity: 1 }], codAmountVnd: 0 },
                  ...{ printedAt, printCount: 0, createdAt: AT },
                },
              ],
          counts: { unprinted: printedAt ? 0 : 1, printed: printedAt ? 1 : 0 },
          ordersWithoutWaybill: [],
        },
      }),
      'GET shipping/print-batches': () => ({ body: [] }),
      'POST shipping/print-batches': () => {
        printedAt = AT;
        return { body: { id: 9, labelCount: 1, size: 'A6', createdAt: AT } };
      },
    });
    const user = userEvent.setup();
    openAdmin('/shipping/print');

    const printButton = await screen.findByRole('button', { name: 'In 1 nhãn' });
    expect(hasStatus('Đang chọn 1 nhãn để in.')).toBe(true);
    await user.click(printButton);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'In phiếu giao hàng' })).toHaveFocus();
    });
  });

  it('taking in stock keeps natural Tab order, moves focus on review, and preserves input on error', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET stock-imports': () => ({ body: { items: [], page: 1, perPage: 20, total: 0 } }),
      'GET suppliers/options': () => ({ body: [{ id: 1, name: 'Bandai VN' }] }),
      'GET products': () => ({
        body: { items: [row(1, { name: 'HG Aerial', importPriceVnd: 300_000 })], page: 1, perPage: 10, total: 1 },
      }),
      'POST stock-imports': () => ({
        status: 409,
        body: { error: 'Phiếu nhập tạm thời không lưu được.', code: 'conflict' },
      }),
    });
    const user = userEvent.setup();
    openAdmin('/stock');

    await user.type(await screen.findByLabelText('Thêm sản phẩm'), 'Aerial');
    await user.click(await screen.findByRole('button', { name: /HG Aerial/ }));

    const qtyInput = screen.getByLabelText('Số lượng');
    const removeButton = screen.getByRole('button', { name: 'Bỏ HG Aerial' });
    expect(qtyInput.compareDocumentPosition(removeButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await user.click(screen.getByRole('combobox', { name: /Nhà cung cấp/ }));
    await user.click(await screen.findByRole('option', { name: 'Bandai VN' }));
    await user.type(screen.getByLabelText('Ghi chú'), 'Lô hàng tháng 12');

    await user.click(screen.getByRole('button', { name: 'Kiểm tra lại phiếu' }));
    const reviewHeading = await screen.findByRole('heading', { name: 'Xác nhận phiếu nhập' });
    await waitFor(() => {
      expect(reviewHeading).toHaveFocus();
    });

    await user.click(screen.getByRole('button', { name: 'Lưu phiếu nhập' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Trạng thái hiện tại không cho phép việc này.');

    await user.click(screen.getByRole('button', { name: 'Quay lại sửa' }));
    expect(await screen.findByLabelText('Ghi chú')).toHaveValue('Lô hàng tháng 12');
  });

  it('correcting stock returns focus on modal close and saving a price rescues focus when submit disables', async () => {
    let savedPrice = 500_000;
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET products/5': () => ({ body: product({ sellingPriceVnd: savedPrice }) }),
      'GET condition-nodes': () => ({ body: [] }),
      'GET categories': () => ({ body: [] }),
      'GET suppliers/options': () => ({ body: [] }),
      'GET products/5/stock-adjustments': () => ({ body: [] }),
      'GET products': () => ({ body: { items: [], page: 1, perPage: 50, total: 0 } }),
      'PATCH products/5': () => {
        savedPrice = 600_000;
        return { body: product({ sellingPriceVnd: savedPrice }) };
      },
    });
    const user = userEvent.setup();
    openAdmin('/products/5');

    const adjustTrigger = await screen.findByRole('button', { name: 'Điều chỉnh tồn kho' });
    await user.click(adjustTrigger);
    await user.click(await screen.findByRole('button', { name: 'Lưu điều chỉnh' }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Số lượng thực tế/)).toHaveFocus();
    });
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(adjustTrigger).toHaveFocus();
    });

    const priceInput = screen.getByLabelText(/Giá bán thực S/);
    await user.clear(priceInput);
    await user.type(priceInput, '600000');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
    });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'MG Freedom' })).toHaveFocus();
    });
  });

  it('confirming a refund announces missing photos as alert and preserves typed reference on error', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN', true) }),
      'GET refunds': () => ({ body: refundPage(refundOf({ status: 'approved' }), { isManual: true }) }),
    });
    const user = userEvent.setup();
    openAdmin('/finance/refunds');

    const refInput = await screen.findByLabelText(/Mã giao dịch ngân hàng/);
    await user.type(refInput, 'FT-20261224-001');
    await user.click(screen.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }));

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((node) => node.textContent.includes('Thêm ít nhất một ảnh giao dịch'))).toBe(true);
    expect(refInput).toHaveValue('FT-20261224-001');
    await waitFor(() => {
      expect(screen.getByLabelText('Ảnh giao dịch')).toHaveFocus();
    });
  });

  it('answering a return focuses the first invalid field', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET returns/5': () => ({ body: returnOf() }),
    });
    const user = userEvent.setup();
    openAdmin('/returns/5');

    await user.click(await screen.findByRole('button', { name: 'Gửi phương án' }));
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: /Phương án xử lý/ })).toHaveFocus();
    });
  });

  it('extending a hold preserves typed days and reason on server refusal', async () => {
    stubAdminApi({
      'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['finance'] } }),
      'GET reservations/5': () => ({ body: holdOf() }),
      'POST reservations/5/extend': () => ({
        status: 409,
        body: { error: 'Đã vượt số ngày gia hạn tối đa.', code: 'conflict' },
      }),
    });
    const user = userEvent.setup();
    openAdmin('/reservations/5');

    const extendSummary = (await screen.findAllByText('Gia hạn')).find(({ tagName }) => tagName === 'SUMMARY')!;
    await user.click(extendSummary);
    const extendBox = within(extendSummary.parentElement!);
    await user.type(extendBox.getByLabelText(/Số ngày thêm/), '7');
    await user.type(extendBox.getByLabelText(/^Lý do/), 'Khách hẹn cuối tuần');
    await user.click(extendBox.getByRole('button', { name: 'Gia hạn' }));

    expect(await extendBox.findByRole('alert')).toHaveTextContent('Trạng thái hiện tại không cho phép việc này.');
    expect(extendBox.getByLabelText(/Số ngày thêm/)).toHaveValue('7');
    expect(extendBox.getByLabelText(/^Lý do/)).toHaveValue('Khách hẹn cuối tuần');
  });

  it('quoting a buyback announces the result and rescues focus to the steps heading', async () => {
    let isQuoted = false;
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET buyback/12': () => ({
        body: isQuoted
          ? buybackOf({
              version: 3,
              status: 'quoted',
              preliminaryOffer: { amountVnd: 1_245_000, details: 'Đủ phụ kiện' },
            })
          : buybackOf(),
      }),
      'POST buyback/12/actions': () => {
        isQuoted = true;
        return { body: buybackOf({ version: 3, status: 'quoted' }) };
      },
    });
    const user = userEvent.setup();
    openAdmin('/buyback/12');

    await user.type(await screen.findByLabelText(/Chi tiết báo giá sơ bộ/), 'Đủ phụ kiện');
    await user.click(screen.getByRole('button', { name: 'Gửi giá sơ bộ' }));

    await waitFor(() => {
      expect(hasStatus('Đã gửi báo giá sơ bộ cho khách.')).toBe(true);
    });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Thao tác xử lý' })).toHaveFocus();
    });
  });

  it('locking a customer returns focus to the triggering button when the dialog closes', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET users': () => ({
        body: {
          items: [
            {
              ...{ id: 3, email: 'an@test.example', firstName: 'An', lastName: 'Nguyễn', phone: '0901234567' },
              ...{
                address: '12 Lê Lợi',
                gender: null,
                birthDate: null,
                avatar: null,
                role: 'USER',
                commerceScopes: [],
                isActive: true,
              },
              ...{ createdAt: AT, updatedAt: AT, completedOrders: 2, lastDeliveredAt: AT },
            },
          ],
          page: 1,
          perPage: 20,
          total: 1,
        },
      }),
      'GET users/stats': () => ({ body: { total: 1, new30Days: 0, purchased: 1, repeat: 0 } }),
    });
    const user = userEvent.setup();
    openAdmin('/customers');

    const lockButton = await screen.findByRole('button', { name: 'Khóa Nguyễn An' });
    await user.click(lockButton);
    await user.click(await screen.findByRole('button', { name: 'Đóng' }));

    await waitFor(() => {
      expect(lockButton).toHaveFocus();
    });
  });
});
