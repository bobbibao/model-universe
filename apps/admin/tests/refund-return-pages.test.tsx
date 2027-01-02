import { act, screen, waitFor, within } from '@testing-library/react';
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

  it('offers a retry button when loading the refund preview fails', async () => {
    let attempts = 0;
    const { user } = openPage('/orders/21', {
      ...CANCELLED,
      [PREVIEW_CALL]: () => {
        attempts += 1;
        return attempts === 1 ? { status: 500, body: { code: 'internal', message: 'error' } } : { body: PREVIEW };
      },
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa thực hiện được.');
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: 'Lập yêu cầu hoàn về tài khoản này' })).toBeInTheDocument();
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

  it('offers a retry button when loading post-delivery refunds fails', async () => {
    let attempts = 0;
    const { user } = openPage('/orders/21', {
      'GET orders/21': () => ({ body: orderOf({ status: 'DELIVERED' }) }),
      'GET orders/21/sale-refunds': () => {
        attempts += 1;
        return attempts === 1 ? { status: 500, body: { code: 'internal', message: 'error' } } : { body: SALE_REFUNDS };
      },
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa thực hiện được.');
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText(/FT-MADE-UP-1/)).toBeInTheDocument();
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
    let releaseCheck: (() => void) | undefined;
    const { user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refundOf({ status: 'approved', payout })) }),
      'POST refunds/4/payout/check': () => ({ body: refundOf({ status: 'approved', payout }) }),
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('/payout/check')) {
        await new Promise<void>((resolve) => {
          releaseCheck = resolve;
        });
      }
      return baseFetch(input, init);
    });
    const checkButton = await screen.findByRole('button', { name: 'Kiểm tra payOS' });
    expect(checkButton).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Gửi lại|Chuyển tiền/ })).not.toBeInTheDocument();
    await user.click(checkButton);
    expect(checkButton).toHaveAttribute('aria-busy', 'true');
    releaseCheck?.();
    expect(await screen.findByText('Lệnh chi cho hồ sơ #4 đang chờ ngân hàng xác nhận.')).toBeInTheDocument();
  });

  it('shows the pending state on the reject button rather than the approve button', async () => {
    let releaseDecision: (() => void) | undefined;
    const { user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refundOf()) }),
      'POST refunds/4/decision': () => ({ body: refundOf({ status: 'rejected' }) }),
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('/decision')) {
        await new Promise<void>((resolve) => {
          releaseDecision = resolve;
        });
      }
      return baseFetch(input, init);
    });
    const approve = await screen.findByRole('button', { name: 'Duyệt, chờ chuyển tiền' });
    const reject = screen.getByRole('button', { name: 'Từ chối' });
    await user.type(screen.getByLabelText(/^Lý do quyết định/), 'Sai tài khoản');
    await user.click(reject);
    expect(reject).toHaveAttribute('aria-busy', 'true');
    expect(approve).not.toHaveAttribute('aria-busy');
    expect(approve).toBeDisabled();
    releaseDecision?.();
    expect(await screen.findByText('Đã từ chối hồ sơ #4.')).toBeInTheDocument();
  });

  it('takes the photo of the transfer from any admin', async () => {
    const { sentTo, user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refundOf({ status: 'approved' }), { isManual: true }) }),
      'POST /api/v1/uploads': () => ({
        status: 201,
        body: { uploadId: 'a', url: '/made-up-storage/a', headers: {} },
      }),
      'PUT /made-up-storage/a': () => ({}),
      'POST /api/v1/uploads/a/complete': () => ({ status: 201, body: { id: 40 } }),
      'POST refunds/4/confirmation': () => ({ body: refundOf({ status: 'completed' }) }),
    });
    await user.type(await screen.findByLabelText(/^Mã giao dịch ngân hàng/), 'FT-MADE-UP-3');
    await user.upload(screen.getByLabelText('Ảnh giao dịch'), new File(['x'], 'a.png', { type: 'image/png' }));
    await user.click(screen.getByRole('checkbox', { name: /Tôi đã chuyển đủ 90\.000/ }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }));
    expect(await screen.findByText(/Đã xác nhận hoàn 90\.000/)).toBeInTheDocument();
    expect(sentTo('POST refunds/4/confirmation')[0]?.body).toEqual({
      ...{ externalReference: 'FT-MADE-UP-3', photoIds: [40] },
    });
  });

  it('keeps the same Idempotency-Key when retrying owner confirmation and changes it after edits', async () => {
    let uploads = 0;
    let confirmations = 0;
    const { sentTo, user } = openPage(
      '/finance/refunds',
      {
        'GET refunds': () => ({ body: refundPage(refundOf({ status: 'approved' }), { isManual: true }) }),
        'POST /api/v1/uploads': () => {
          uploads += 1;
          return {
            status: 201,
            body: { uploadId: `u-${uploads}`, url: `/made-up-storage/u-${uploads}`, headers: {} },
          };
        },
        'PUT /made-up-storage/u-1': () => ({}),
        'POST /api/v1/uploads/u-1/complete': () => ({ status: 201, body: { id: 40 } }),
        'POST refunds/4/confirmation': () => {
          confirmations += 1;
          return confirmations < 3 ? refusal(503, 'PAYMENT_UNAVAILABLE') : { body: refundOf({ status: 'completed' }) };
        },
      },
      { isOwner: true },
    );
    const refInput = await screen.findByLabelText(/^Mã giao dịch ngân hàng/);
    await user.type(refInput, 'FT-MADE-UP-3');
    await user.upload(screen.getByLabelText('Ảnh giao dịch'), new File(['x'], 'a.png', { type: 'image/png' }));
    await user.click(screen.getByRole('checkbox', { name: /Tôi đã chuyển đủ 90\.000/ }));
    const submit = screen.getByRole('button', { name: 'Xác nhận đã hoàn tiền' });

    await user.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa kết nối được payOS.');
    await user.click(submit);
    await waitFor(() => {
      expect(sentTo('POST refunds/4/confirmation')).toHaveLength(2);
    });
    expect(uploads).toBe(1);

    await user.clear(refInput);
    await user.type(refInput, 'FT-MADE-UP-4');
    await user.click(submit);
    expect(await screen.findByText(/Đã xác nhận hoàn 90\.000/)).toBeInTheDocument();

    const keys = sentTo('POST refunds/4/confirmation').map(({ requestKey }) => requestKey);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it.each([
    ['rejected', 'FAILED', 'Lệnh chi payOS cho hồ sơ #4 thất bại. Khách chưa được hoàn tiền.'],
    ['completed', 'SUCCEEDED', 'Đã hoàn tiền cho hồ sơ #4.'],
    ['approved', 'PROCESSING', 'Lệnh chi cho hồ sơ #4 đang chờ ngân hàng xác nhận.'],
  ] as const)('reports the %s payout status from the server response', async (status, state, title) => {
    let refund = refundOf({ status: 'approved' });
    const { user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refund) }),
      'POST refunds/4/payout': () => {
        refund = refundOf({ status, version: 4, payout: { referenceId: 'MU-RF-4', state, providerId: 'made-up' } });
        return { body: refund };
      },
    });
    await user.click(await screen.findByRole('checkbox', { name: /Tôi đã đối chiếu/ }));
    await user.click(screen.getByRole('button', { name: 'Chuyển tiền qua payOS' }));
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByText(/Đã gửi lệnh chi/)).not.toBeInTheDocument();
  });

  it.each([
    ['rejected', 'FAILED', 'Lệnh chi payOS cho hồ sơ #4 thất bại. Khách chưa được hoàn tiền.'],
    ['approved', 'ON_HOLD', /^Hồ sơ #4: payOS đang tạm giữ lệnh chi, khách chưa nhận được tiền/],
    ['approved', 'REVERSED', /^Hồ sơ #4: Tiền đã bị trả về, khách chưa nhận được/],
  ] as const)('says that the customer has no money yet when a check finds %s, %s', async (status, state, title) => {
    const payout = { referenceId: 'MU-RF-4', providerId: 'made-up' };
    let refund = refundOf({ status: 'approved', payout: { ...payout, state: 'PROCESSING' } });
    const { user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refund) }),
      'POST refunds/4/payout/check': () => {
        refund = refundOf({ status, version: 4, payout: { ...payout, state } });
        return { body: refund };
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Kiểm tra payOS' }));
    expect(await screen.findByText(title)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText(/đang chờ ngân hàng xác nhận/i)).not.toBeInTheDocument();
    });
  });

  it.each([
    ['PAYOUT_UNCONFIRMED', 'Chưa rõ kết quả lệnh chi.'],
    ['PAYOUT_MISMATCH', 'Kết quả của payOS không khớp hồ sơ hoàn tiền.'],
  ])('keeps the warning of %s and sends the version of the refreshed refund', async (reason, warning) => {
    const payout = { referenceId: 'MU-RF-4', state: 'SUBMITTING' } as const;
    let refund = refundOf({ status: 'approved' });
    const { sentTo, user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refund) }),
      'POST refunds/4/payout': () => {
        if (!refund.payout) {
          refund = refundOf({ status: 'approved', version: 3, payout });
          return refusal(503, reason);
        }
        refund = refundOf({
          status: 'approved',
          version: 5,
          payout: { ...payout, state: 'PROCESSING', providerId: 'made-up' },
        });
        return { body: refund };
      },
      'POST refunds/4/payout/check': () => refusal(409, 'PAYOUT_NOT_FOUND'),
    });
    await user.click(await screen.findByRole('checkbox', { name: /Tôi đã đối chiếu/ }));
    await user.click(screen.getByRole('button', { name: 'Chuyển tiền qua payOS' }));
    const check = await screen.findByRole('button', { name: 'Kiểm tra payOS' });
    expect(await screen.findByRole('alert')).toHaveTextContent(warning);

    await user.click(check);
    expect(await screen.findByRole('alert')).toHaveTextContent('payOS chưa thấy lệnh chi này.');

    await user.click(screen.getByRole('button', { name: 'Gửi lại cùng mã payOS' }));
    expect(await screen.findByText('Lệnh chi cho hồ sơ #4 đang chờ ngân hàng xác nhận.')).toBeInTheDocument();
    expect(sentTo('POST refunds/4/payout')[1]?.body).toEqual({ expectedVersion: 3 });
    const keys = sentTo('POST refunds/4/payout').map(({ requestKey }) => requestKey);
    expect(keys).toHaveLength(2);
    // Another body: the server refuses a key it knows with a different one. payOS pays a reference once.
    expect(keys[1]).not.toBe(keys[0]);
  });

  it('removes resend when a check finds the transfer at payOS', async () => {
    const payout = { referenceId: 'MU-RF-4', state: 'SUBMITTING' } as const;
    let refund = refundOf({ status: 'approved', payout });
    const { user } = openPage('/finance/refunds', {
      'GET refunds': () => ({ body: refundPage(refund) }),
      'POST refunds/4/payout/check': () => {
        refund = refundOf({
          status: 'approved',
          version: 3,
          payout: { ...payout, state: 'PROCESSING', providerId: 'made-up' },
        });
        return { body: refund };
      },
    });
    expect(await screen.findByRole('button', { name: 'Gửi lại cùng mã payOS' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kiểm tra payOS' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Gửi lại|Chuyển tiền/ })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Kiểm tra payOS' })).toBeEnabled();
  });
});

describe('the returns', () => {
  const undecided = (values: Parameters<typeof returnOf>[0] = {}) =>
    returnOf({ code: null, stage: 'waiting', confirmedAt: null, resolutionStatus: 'pending', ...values });

  it('lists those that wait, and all of them when asked', async () => {
    const { sentTo, user, address } = openPage('/returns', {
      'GET returns': () => ({ body: { items: [returnOf()], page: 1, perPage: 20, total: 1 } }),
    });
    const returnLink = await screen.findByRole('link', { name: 'KN5' });
    expect(returnLink).toHaveAttribute('href', '/returns/5');
    expect(returnLink.parentElement).toHaveClass('max-sm:min-h-11');
    expect(returnLink.parentElement).not.toHaveClass('min-h-11');
    const orderLink = screen.getByRole('link', { name: 'MU21' });
    expect(orderLink).toHaveClass('max-sm:min-h-11');
    expect(orderLink).not.toHaveClass('min-h-11');
    expect(sentTo('GET returns')[0]?.search).toBe('?page=1&perPage=10&turn=shop');
    await user.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await user.click(await screen.findByRole('option', { name: 'Tất cả trạng thái' }));
    await waitFor(() => {
      expect(address()).toBe('/returns?status=all');
    });
    expect(sentTo('GET returns').at(-1)?.search).toBe('?page=1&perPage=10');
  });

  it('offers a retry button when a later return list load fails', async () => {
    let attempts = 0;
    const { sentTo, user } = openPage('/returns', {
      'GET returns': () => {
        attempts += 1;
        if (attempts === 2) return { status: 500, body: { code: 'internal', message: 'error' } };
        return { body: { items: [returnOf()], page: 1, perPage: 10, total: 1 } };
      },
    });
    expect(await screen.findByRole('link', { name: 'KN5' })).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await user.click(await screen.findByRole('option', { name: 'Tất cả trạng thái' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa thực hiện được.');
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(sentTo('GET returns')).toHaveLength(3);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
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
      'GET returns/5': () => ({ body: undecided() }),
      'PUT returns/5/intake': () => ({ body: returnOf({ status: 'REJECTED' }) }),
    });
    const refuse = await screen.findByRole('button', { name: 'Từ chối khiếu nại' });
    await user.click(refuse);
    expect(screen.getByText('Ghi điều khách cần biết.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Lời nhắn cho khách/), 'Video không thấy lỗi');
    await user.click(refuse);
    await user.click(await screen.findByRole('button', { name: 'Từ chối' }));
    await waitFor(() => {
      expect(sentTo('PUT returns/5/intake')[0]?.body).toEqual({ decision: 'REJECTED', note: 'Video không thấy lỗi' });
    });
  });

  it('confirms a complaint before anything can be offered or taken in', async () => {
    let current = undecided();
    const { sentTo, user } = openPage('/returns/5', {
      'GET returns/5': () => ({ body: current }),
      'POST returns/5/confirmation': () => {
        current = returnOf({ resolutionStatus: 'pending' });
        return { body: current };
      },
    });
    const confirm = await screen.findByRole('button', { name: 'Xác nhận khiếu nại' });
    expect(screen.getByRole('heading', { name: 'Yêu cầu #5' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi phương án' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ghi nhận đã nhận hàng' })).not.toBeInTheDocument();
    await user.click(confirm);
    expect(await screen.findByRole('heading', { name: 'Khiếu nại KN5' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gửi phương án' })).toBeInTheDocument();
    expect(sentTo('POST returns/5/confirmation')).toHaveLength(1);
  });

  it('asks for more evidence in words, and does not refuse while the customer has time', async () => {
    let current = undecided();
    const { sentTo, user } = openPage('/returns/5', {
      'GET returns/5': () => ({ body: current }),
      'POST returns/5/evidence-request': () => {
        const evidenceRequest = { note: 'Quay lại khớp vai', dueAt: '2026-12-25T03:00:00.000Z' };
        current = undecided({ stage: 'evidence', evidenceRequest });
        return { body: current };
      },
    });
    const ask = await screen.findByRole('button', { name: 'Hỏi thêm bằng chứng' });
    await user.click(ask);
    expect(screen.getByText('Ghi điều khách cần biết.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Lời nhắn cho khách/), 'Quay lại khớp vai');
    await user.click(ask);
    expect(await screen.findByText('Đã hỏi: Quay lại khớp vai')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Từ chối khiếu nại' })).not.toBeInTheDocument();
    expect(sentTo('POST returns/5/evidence-request')[0]?.body).toEqual({ note: 'Quay lại khớp vai' });
  });

  it('finds a complaint by its code, wherever it is', async () => {
    const { sentTo, user, address } = openPage('/returns', {
      'GET returns': () => ({ body: { items: [returnOf()], page: 1, perPage: 10, total: 1 } }),
    });
    await user.type(await screen.findByPlaceholderText(/^Tìm mã khiếu nại/), 'KN5');
    await waitFor(() => {
      expect(sentTo('GET returns').at(-1)?.search).toBe('?page=1&perPage=10&q=KN5');
    });
    expect(address()).toBe('/returns?q=KN5');
    await user.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await user.click(await screen.findByRole('option', { name: 'Cần shop xử lý' }));
    await waitFor(() => {
      expect(sentTo('GET returns').at(-1)?.search).toBe('?page=1&perPage=10&turn=shop&q=KN5');
    });
  });

  it('opens a complaint the customer told the shop elsewhere', async () => {
    const { sentTo, user, address } = openPage('/returns/new', {
      'GET orders/21': () => ({ body: orderOf({ status: 'DELIVERED', deliveredAt: '2026-12-20T03:00:00.000Z' }) }),
      'POST returns': () => ({ status: 201, body: returnOf({ isOpenedByShop: true }) }),
      'GET returns/5': () => ({ body: returnOf({ isOpenedByShop: true }) }),
    });
    const code = await screen.findByLabelText(/^Mã đơn/);
    await user.type(code, 'đơn hôm qua');
    await user.click(screen.getByRole('button', { name: 'Tìm đơn' }));
    expect(screen.getByText('Nhập mã đơn, như MU120.')).toBeInTheDocument();
    await user.clear(code);
    await user.type(code, 'mu21');
    await user.click(screen.getByRole('button', { name: 'Tìm đơn' }));

    const open = await screen.findByRole('button', { name: 'Mở và xác nhận khiếu nại' });
    await user.click(open);
    expect(screen.getByText('Chọn ít nhất một sản phẩm.')).toBeInTheDocument();
    expect(screen.getByText('Ghi nội dung khách đã báo.')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /^Số lượng khiếu nại/ }));
    await user.click(await screen.findByRole('option', { name: '1' }));
    await user.click(screen.getByRole('combobox', { name: /^Lý do/ }));
    await user.click(await screen.findByRole('option', { name: 'Thiếu phụ kiện đã cam kết' }));
    await user.type(screen.getByLabelText(/^Nội dung khiếu nại/), 'Zalo: thiếu tay cầm');
    await user.click(open);
    await waitFor(() => {
      expect(address()).toBe('/returns/5');
    });
    expect(sentTo('POST returns')[0]?.body).toEqual({
      ...{ orderId: 21, note: 'Zalo: thiếu tay cầm', evidenceIds: [] },
      lines: [{ orderItemId: 1, quantity: 1, reason: 'missing_accessories' }],
    });
    expect(await screen.findByText(/^Khách báo, shop ghi lại/)).toBeInTheDocument();
  });

  it('opens none for an order that is not there yet', async () => {
    openPage('/returns/new?order=21', { 'GET orders/21': () => ({ body: orderOf({ status: 'SHIPPED' }) }) });
    expect(await screen.findByText(/chưa giao xong nên chưa mở khiếu nại được/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mở và xác nhận khiếu nại' })).not.toBeInTheDocument();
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
