import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { row } from './catalog-fixtures';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { orderOf, refundOf, refundPage, returnOf } from './order-fixtures';
import { openAdmin } from './render-admin';
import { deliveryOf } from './shipping-fixtures';

type Answers = Parameters<typeof stubAdminApi>[0];

const DELIVERY: Answers = {
  'GET notifications/orders/21': () => ({ body: { alerts: [], customerNotices: [] } }),
  'GET orders/21/shipments': () => ({ body: deliveryOf() }),
};

const openPage = (path: string, answers: Answers, { scopes = ['finance'], isOwner = false } = {}) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: { ...signedIn('ADMIN', isOwner), scopes } }),
    ...DELIVERY,
    ...answers,
  });
  const sentTo = (call: string) => calls.filter((made) => made.call === call);
  return { sentTo, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const PREVIEW = {
  ...{ amountVnd: 90_000, obstacle: null, isAutomatic: false, perRefundCapVnd: 100_000, dailyLeftVnd: null },
  account: { bankName: 'ACB', maskedAccount: '••••1122', accountName: 'AN NGUYEN' },
};
const CANCELLED: Answers = {
  'GET orders/21': () => ({
    body: orderOf({ status: 'CANCELLED', cancelReason: 'other', cancelledBy: 'staff', refundableVnd: 90_000 }),
  }),
};
const SALE_REFUNDS = {
  refunds: [
    {
      ...{ id: 1, orderId: 21, actorUserId: 8, externalReference: 'FT-MADE-UP-1', reason: 'Thiếu phụ kiện' },
      ...{ merchandiseVnd: 50_000, shippingVnd: 37_000, lineRefunds: null, createdAt: '2026-12-24T03:00:00.000Z' },
    },
  ],
  left: { merchandiseVnd: 850_000, shippingVnd: 0 },
};
const PREVIEW_CALL = 'GET orders/21/refund-to-source';

describe('the money of a cancelled order', () => {
  it('goes back to the account that paid, and is asked for once', async () => {
    const { sentTo, user } = openPage('/orders/21', {
      ...CANCELLED,
      [PREVIEW_CALL]: () => ({ body: PREVIEW }),
      'POST orders/21/refund-to-source': () => refusal(409, 'REFUND_TO_SOURCE_UNAVAILABLE'),
    });
    const send = await screen.findByRole('button', { name: 'Lập yêu cầu hoàn về tài khoản này' });
    expect(screen.getByText(/ACB · ••••1122 · AN NGUYEN/)).toBeInTheDocument();
    await user.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa hoàn được về tài khoản đã thanh toán.');
    await user.click(send);
    const keys = sentTo('POST orders/21/refund-to-source').map(({ requestKey }) => requestKey);
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(1);
  });

  it('goes to the account the customer names when the payment does not say one', async () => {
    const { sentTo, user } = openPage('/orders/21', {
      ...CANCELLED,
      [PREVIEW_CALL]: () => ({ body: { ...PREVIEW, obstacle: 'no_source', account: null } }),
      'POST orders/21/refunds': () => ({ body: refundOf() }),
    });
    expect(await screen.findByText(/không được trả qua payOS/)).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /Ngân hàng nhận/ }));
    await user.click(await screen.findByRole('option', { name: 'ACB' }));
    await user.type(screen.getByLabelText(/^Số tài khoản/), '0000 1111-22');
    await user.type(screen.getByLabelText(/^Tên chủ tài khoản/), 'AN NGUYEN');
    await user.type(screen.getByLabelText(/^Lý do và thông tin/), 'Khách hủy đơn');
    await user.click(screen.getByRole('button', { name: 'Lập yêu cầu hoàn tiền' }));
    await waitFor(() => {
      expect(sentTo('POST orders/21/refunds')[0]?.body).toEqual({
        ...{ amountVnd: 90_000, reason: 'Khách hủy đơn' },
        account: { bank: '970416', number: '0000111122', holder: 'AN NGUYEN' },
      });
    });
  });

  it('is not looked up for an admin without the right to refund', async () => {
    const { sentTo } = openPage('/orders/21', CANCELLED, { scopes: [] });
    expect(await screen.findByText('Hoàn về tài khoản khác')).toBeInTheDocument();
    expect(sentTo(PREVIEW_CALL)).toHaveLength(0);
    expect(screen.queryByRole('link', { name: 'Mở danh sách hoàn tiền' })).not.toBeInTheDocument();
  });

  it('asks for the split of a refund after the delivery when the server needs it', async () => {
    const { sentTo, user } = openPage('/orders/21', {
      'GET orders/21': () => ({ body: orderOf({ status: 'DELIVERED' }) }),
      'GET orders/21/sale-refunds': () => ({ body: SALE_REFUNDS }),
      'POST orders/21/sale-refunds': () => refusal(400, 'REFUND_NOT_ALLOCATED'),
    });
    expect(await screen.findByText(/FT-MADE-UP-1/)).toBeInTheDocument();
    expect(screen.getByText('Còn có thể hoàn: tiền hàng 850.000 ₫, phí vận chuyển 0 ₫.')).toBeInTheDocument();
    await user.click(screen.getByText('Ghi nhận khoản đã hoàn', { selector: 'summary' }));
    await user.type(screen.getByLabelText('Tiền hàng đã hoàn'), '50000');
    await user.type(screen.getByLabelText(/^Mã giao dịch/), 'FT-MADE-UP-2');
    await user.type(screen.getByLabelText(/^Lý do/), 'Hộp móp');
    await user.click(screen.getByRole('checkbox', { name: /đã rời tài khoản/ }));
    const send = screen.getByRole('button', { name: 'Ghi nhận khoản đã hoàn' });
    await user.click(send);
    await user.type(await screen.findByLabelText('Trong đó: HG Aerial'), '50000');
    await user.click(send);
    await waitFor(() => {
      expect(sentTo('POST orders/21/sale-refunds')).toHaveLength(2);
    });
    const bodies = sentTo('POST orders/21/sale-refunds').map(({ body }) => body);
    expect(bodies[0]).toMatchObject({ merchandiseVnd: 50_000, lineRefunds: null });
    expect(bodies[1]).toMatchObject({ lineRefunds: [{ orderItemId: 1, merchandiseVnd: 50_000 }] });
  });
});

describe('the refunds after a delivery', () => {
  it('take no more once everything went back', async () => {
    openPage('/orders/21', {
      'GET orders/21': () => ({ body: orderOf({ status: 'DELIVERED' }) }),
      'GET orders/21/sale-refunds': () => ({ body: { ...SALE_REFUNDS, left: { merchandiseVnd: 0, shippingVnd: 0 } } }),
    });
    expect(await screen.findByText('Không còn khoản nào có thể hoàn.')).toBeInTheDocument();
    expect(screen.queryByText('Ghi nhận khoản đã hoàn')).not.toBeInTheDocument();
  });
});

describe('the list of refunds', () => {
  it('keeps the open tab in the address, one step back for each', async () => {
    const { sentTo, user, address, goBack } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refundOf()) }),
    });
    await user.click(await screen.findByRole('tab', { name: /^Từ chối/ }));
    await waitFor(() => {
      expect(address()).toBe('/finance/refunds?tab=rejected');
    });
    expect(screen.getByRole('tab', { name: /^Từ chối/ })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: /^Đã hoàn/ }));
    await waitFor(() => {
      expect(address()).toBe('/finance/refunds?tab=completed');
    });
    await act(goBack);
    expect(address()).toBe('/finance/refunds?tab=rejected');
    await act(goBack);
    expect(address()).toBe('/finance/refunds');
    expect(screen.getByRole('tab', { name: /^Cần xử lý/ })).toHaveAttribute('aria-selected', 'true');
    expect(sentTo('GET refunds')).toHaveLength(1);
  });

  it('needs a reason and a second person', async () => {
    const { sentTo, user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refundOf()) }),
      'POST refunds/4/decision': () => refusal(403, 'SECOND_APPROVER_REQUIRED'),
    });
    const approve = await screen.findByRole('button', { name: 'Duyệt, chờ chuyển tiền' });
    await user.click(approve);
    expect(sentTo('POST refunds/4/decision')).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Lý do quyết định/), 'Đã đối chiếu');
    await user.click(approve);
    expect(await screen.findByRole('alert')).toHaveTextContent('Người duyệt phải khác người lập yêu cầu.');
    expect(sentTo('POST refunds/4/decision')[0]?.body).toEqual({
      ...{ isApproved: true, reason: 'Đã đối chiếu', expectedVersion: 2 },
    });
  });

  it('sends an approved refund only after somebody compared the account', async () => {
    const { sentTo, user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refundOf({ status: 'approved' })) }),
      'POST refunds/4/payout': () => refusal(503, 'PAYMENT_UNAVAILABLE'),
    });
    const send = await screen.findByRole('button', { name: 'Chuyển tiền qua payOS' });
    expect(send).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Tôi đã đối chiếu/ }));
    await user.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa kết nối được payOS.');
    expect(sentTo('POST refunds/4/payout')[0]).toMatchObject({ body: { expectedVersion: 2 } });
  });

  it('only asks payOS again once it named the transfer', async () => {
    const payout = { referenceId: 'MU-RF-4', state: 'PROCESSING', providerId: 'made-up' } as const;
    openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refundOf({ status: 'approved', payout })) }),
    });
    expect(await screen.findByRole('button', { name: 'Kiểm tra payOS' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Gửi lại|Chuyển tiền/ })).not.toBeInTheDocument();
  });

  it('leaves refunds by hand to the owner', async () => {
    const answers: Answers = {
      'GET refunds': () => ({ body: refundPage(refundOf({ status: 'approved' }), { isManual: true }) }),
    };
    openPage('/finance/refunds', answers);
    expect(await screen.findByText('Chủ cửa hàng chuyển tiền và xác nhận khoản này.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chuyển tiền|Xác nhận/ })).not.toBeInTheDocument();
  });

  it('takes the photo of the transfer from the owner', async () => {
    const { sentTo, user } = openPage(
      '/finance/refunds',
      {
        'GET refunds': () => ({ body: refundPage(refundOf({ status: 'approved' }), { isManual: true }) }),
        'POST /api/v1/uploads': () => ({
          status: 201,
          body: { uploadId: 'a', url: '/made-up-storage/a', headers: {} },
        }),
        'PUT /made-up-storage/a': () => ({}),
        'POST /api/v1/uploads/a/complete': () => ({ status: 201, body: { id: 40 } }),
        'POST refunds/4/confirmation': () => ({ body: refundOf({ status: 'completed' }) }),
      },
      { isOwner: true },
    );
    await user.type(await screen.findByLabelText(/^Mã giao dịch ngân hàng/), 'FT-MADE-UP-3');
    await user.upload(screen.getByLabelText('Ảnh giao dịch'), new File(['x'], 'a.png', { type: 'image/png' }));
    await user.click(screen.getByRole('checkbox', { name: /Tôi đã chuyển đủ 90\.000/ }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }));
    expect(await screen.findByText(/Đã xác nhận hoàn 90\.000/)).toBeInTheDocument();
    expect(sentTo('POST refunds/4/confirmation')[0]?.body).toEqual({
      ...{ externalReference: 'FT-MADE-UP-3', photoIds: [40] },
    });
  });
});

describe('the returns', () => {
  it('lists those that wait, and all of them when asked', async () => {
    const { sentTo, user, address } = openPage('/returns', {
      'GET returns': () => ({ body: { items: [returnOf()], page: 1, perPage: 20, total: 1 } }),
    });
    expect(await screen.findByRole('link', { name: '#5' })).toHaveAttribute('href', '/returns/5');
    expect(sentTo('GET returns')[0]?.search).toBe('?page=1&perPage=9&status=REQUESTED');
    await user.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await user.click(await screen.findByRole('option', { name: 'Tất cả trạng thái' }));
    await waitFor(() => {
      expect(address()).toBe('/returns?status=all');
    });
    expect(sentTo('GET returns').at(-1)?.search).toBe('?page=1&perPage=9');
  });

  it('takes the goods in at a condition and an amount', async () => {
    const { sentTo, user } = openPage('/returns/5', {
      'GET returns/5': () => ({ body: returnOf() }),
      'PUT returns/5/intake': () => refusal(409, 'REFUND_TOO_HIGH'),
    });
    const receive = await screen.findByRole('button', { name: 'Ghi nhận đã nhận hàng' });
    await user.click(receive);
    expect(screen.getByText('Chọn tình trạng.')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /Tình trạng thực nhận/ }));
    await user.click(await screen.findByRole('option', { name: 'Hư hỏng' }));
    await user.click(receive);
    expect(await screen.findByRole('alert')).toHaveTextContent('vượt quá số khách đã trả');
    expect(sentTo('PUT returns/5/intake')[0]?.body).toEqual({
      ...{ decision: 'RECEIVED', note: null },
      findings: [{ lineId: 9, condition: 'damaged', refundAmountVnd: 450_000 }],
    });
  });

  it('refuses a return only with a reason', async () => {
    const { sentTo, user } = openPage('/returns/5', {
      'GET returns/5': () => ({ body: returnOf() }),
      'PUT returns/5/intake': () => ({ body: returnOf({ status: 'REJECTED' }) }),
    });
    const refuse = await screen.findByRole('button', { name: 'Từ chối yêu cầu' });
    await user.click(refuse);
    expect(screen.getByText('Ghi rõ lý do từ chối.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Thông tin kiểm tra/), 'Video không thấy lỗi');
    await user.click(refuse);
    await user.click(await screen.findByRole('button', { name: 'Từ chối' }));
    await waitFor(() => {
      expect(sentTo('PUT returns/5/intake')[0]?.body).toEqual({ decision: 'REJECTED', note: 'Video không thấy lỗi' });
    });
  });

  it('offers another model against the version on the screen', async () => {
    const { sentTo, user } = openPage('/returns/5', {
      'GET returns/5': () => ({ body: returnOf({ resolutionVersion: 1, resolutionStatus: 'rejected' }) }),
      'GET products': () => ({ body: { items: [row(3)], page: 1, perPage: 10, total: 1 } }),
      'POST returns/5/resolution': () => refusal(409, 'VERSION_CONFLICT'),
    });
    await user.click(await screen.findByRole('combobox', { name: /Phương án xử lý/ }));
    await user.click(await screen.findByRole('option', { name: 'Đổi mô hình' }));
    await user.type(screen.getByLabelText(/^Nội dung gửi khách/), 'Đổi chiếc mới');
    const send = screen.getByRole('button', { name: 'Gửi phương án' });
    await user.click(send);
    expect(screen.getByText('Chọn hàng thay thế.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Tìm mô hình/), 'Mẫu');
    await user.click(await screen.findByRole('button', { name: /Mẫu 3/ }));
    await user.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('Phương án vừa thay đổi.');
    expect(sentTo('POST returns/5/resolution')[0]?.body).toEqual({
      ...{ expectedVersion: 1, outcome: 'exchange', details: 'Đổi chiếc mới', productId: 3, quantity: 1 },
    });
  });

  it('closes a refund only when the money was seen', async () => {
    const resolutionTerms = { outcome: 'partial_refund', details: 'Hoàn một phần', refundVnd: 150_000 } as const;
    const { sentTo, user } = openPage('/returns/5', {
      'GET returns/5': () => ({
        body: returnOf({ status: 'RECEIVED', resolutionVersion: 1, resolutionStatus: 'accepted', resolutionTerms }),
      }),
      'POST returns/5/resolution/fulfill': () => ({ body: returnOf({ resolutionStatus: 'resolved' }) }),
    });
    await user.type(await screen.findByLabelText(/^Mã giao dịch ngân hàng/), 'FT-MADE-UP-4');
    await user.type(screen.getByLabelText(/^Việc đã làm/), 'Đã chuyển khoản');
    const save = screen.getByRole('button', { name: 'Ghi nhận đã hoàn tất' });
    await user.click(save);
    expect(sentTo('POST returns/5/resolution/fulfill')).toHaveLength(0);
    await user.click(screen.getByRole('checkbox', { name: /đã nhận đúng 150\.000/ }));
    await user.click(save);
    await waitFor(() => {
      expect(sentTo('POST returns/5/resolution/fulfill')[0]?.body).toEqual({
        ...{ expectedVersion: 1, externalReference: 'FT-MADE-UP-4', details: 'Đã chuyển khoản' },
        ...{ isMoneyVerified: true, isHandoverVerified: false },
      });
    });
  });
});
