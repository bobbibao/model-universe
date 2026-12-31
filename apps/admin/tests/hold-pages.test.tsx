import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Hold, HoldMoney } from '../src/features/holds/utils/hold';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { refundOf } from './order-fixtures';
import { orderCode } from '../src/features/orders/utils/order';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T03:00:00.000Z';
const NO_MONEY: HoldMoney = {
  ...{ unallocatedVnd: 0, refundedVnd: 0, forfeitedVnd: 0, unresolvedDepositVnd: 0 },
  ...{ evidence: [], refunds: [], payments: [] },
};
const DEPOSIT: HoldMoney = {
  ...NO_MONEY,
  unresolvedDepositVnd: 200_000,
  payments: [
    {
      ...{ id: 1, kind: 'receipt', amountVnd: 200_000, externalReference: 'FT-1', reason: 'Seen', createdAt: AT },
      ...{ actorUserId: 9, metadata: {} },
    },
  ],
};
const holdOf = (values: Partial<Hold> = {}): Hold => ({
  ...{ id: 5, customerUserId: 1, productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp', quantity: 1 },
  ...{ unitPriceVnd: 1_000_000, originalMerchandiseVnd: 1_000_000, discountVnd: 0, totalVnd: 1_000_000 },
  ...{ paidVnd: 200_000, remainingVnd: 800_000, minimumInitialVnd: 200_000, paymentState: 'HOLD_ACTIVE' },
  ...{ status: 'holding', startedAt: AT, expiresAt: AT, extensionDays: 0, isStockHeld: true, deliveryMethod: null },
  ...{ recipient: null, orderId: null, ruleVersion: '2026-01', policyVersion: 1, acceptedTerms: null },
  ...{ couponCode: null, benefitSnapshot: null, depositTransferredVnd: 0, depositTransferredAt: null },
  ...{ needsReconciliation: false, isDisputed: false, isPaymentReversed: false, snapshot: {}, createdAt: AT },
  customer: { name: 'An Nguyễn', email: 'an@shop.example', phone: '0900000001' },
  events: [{ id: 1, action: 'requested', reason: null, createdAt: AT }],
  money: DEPOSIT,
  ...values,
});

const openHold = (
  hold: Hold,
  answers: Answers = {},
  { role = 'ADMIN', scopes = ['finance'] }: { role?: 'ADMIN' | 'STAFF'; scopes?: string[] } = {},
) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: { ...signedIn(role), scopes } }),
    'GET reservations/5': () => ({ body: hold }),
    ...answers,
  });
  const sentTo = (call: string) => calls.filter((made) => made.call === call);
  return { calls, sentTo, user: userEvent.setup(), ...openAdmin('/reservations/5') };
};
/** A form that is folded away. */
const unfold = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
  const summary = (await screen.findAllByText(title)).find(({ tagName }) => tagName === 'SUMMARY')!;
  await user.click(summary);
  return within(summary.parentElement!);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it('lists the holds and shows those of one status', async () => {
  stubAdminApi({
    'GET me': () => ({ body: signedIn('STAFF') }),
    'GET reservations': () => ({ body: [holdOf(), holdOf({ id: 6, status: 'cancel_requested', isDisputed: true })] }),
  });
  openAdmin('/reservations?status=cancel_requested');
  const holdLink = await screen.findByRole('link', { name: 'H6' });
  expect(holdLink).toHaveAttribute('href', '/reservations/6');
  expect(holdLink.parentElement).toHaveClass('max-sm:min-h-11');
  expect(holdLink.parentElement).not.toHaveClass('min-h-11');
  expect(screen.getByText('Đang tranh chấp')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'H5' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
  expect(screen.getByRole('option', { name: 'Đã thanh toán đủ' })).toBeVisible();
  expect(screen.getByRole('option', { name: 'Đã thanh toán đủ (quy tắc cũ)' })).toBeVisible();
});

describe('money of a hold', () => {
  it('is written down with the line of the bank statement, and a retry keeps its key', async () => {
    const { sentTo, user } = openHold(
      holdOf({ paidVnd: 0, remainingVnd: 1_000_000, status: 'awaiting_payment', startedAt: null, money: NO_MONEY }),
      { 'POST reservations/5/payments': () => refusal(409, 'PAYMENT_REFERENCE_REUSED') },
    );
    const form = await unfold(user, 'Ghi nhận tiền khách chuyển');
    const send = form.getByRole('button', { name: 'Xác nhận đã nhận tiền' });
    await user.type(form.getByLabelText(/^Mã giao dịch/), 'FT-ABC-1');
    await user.type(form.getByLabelText(/^Thông tin đối chiếu/), 'Sao kê sáng');
    await user.click(form.getByRole('checkbox'));
    await user.click(send);
    expect(sentTo('POST reservations/5/payments')).toHaveLength(0);
    await user.type(form.getByLabelText(/^Chứng từ ngân hàng/), '24/12 dòng 8');
    await user.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('đã được ghi nhận cho một khoản khác');
    await user.click(send);
    await waitFor(() => {
      expect(sentTo('POST reservations/5/payments')).toHaveLength(2);
    });
    const [first, second] = sentTo('POST reservations/5/payments');
    expect(first?.body).toEqual({
      ...{ amountVnd: 200_000, externalReference: 'FT-ABC-1', bankEvidenceReference: '24/12 dòng 8' },
      ...{ reason: 'Sao kê sáng', moneyVerified: true },
    });
    expect(first?.requestKey).toBeTruthy();
    expect(second?.requestKey).toBe(first?.requestKey);
  });

  it('is not shown to staff, who cannot change the hold either', async () => {
    const { calls } = openHold(holdOf({ money: null }), {}, { role: 'STAFF', scopes: [] });
    expect(await screen.findByText('Chỉ quản trị viên được đổi lượt giữ hàng này.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tiền' })).not.toBeInTheDocument();
    expect(screen.queryByText('Gia hạn')).not.toBeInTheDocument();
    expect(calls.filter(({ call }) => isWrite(call))).toHaveLength(0);
  });

  it('is read only for an admin without the right to money', async () => {
    openHold(holdOf(), {}, { scopes: [] });
    expect(await screen.findByText(/Đã nhận tiền/)).toBeInTheDocument();
    expect(screen.queryByText('Ghi nhận tiền khách chuyển')).not.toBeInTheDocument();
    expect(screen.queryByText('Ngân hàng lấy lại tiền')).not.toBeInTheDocument();
    expect(screen.queryByText('Đánh dấu tranh chấp')).not.toBeInTheDocument();
  });

  it('goes back to the account that paid once the hold ended', async () => {
    const path = 'reservations/5/refund-to-source';
    const { sentTo, user } = openHold(holdOf({ status: 'cancelled', isStockHeld: false }), {
      [`GET ${path}`]: () => ({
        body: {
          ...{ amountVnd: 200_000, obstacle: null, isAutomatic: false, perRefundCapVnd: 100_000, dailyLeftVnd: null },
          account: { bankName: 'ACB', maskedAccount: '••••1122', accountName: 'AN NGUYEN' },
        },
      }),
      [`POST ${path}`]: () => ({ body: refundOf() }),
    });
    await user.click(await screen.findByRole('button', { name: 'Lập yêu cầu hoàn về tài khoản này' }));
    await waitFor(() => {
      expect(sentTo(`POST ${path}`)[0]?.requestKey).toBeTruthy();
    });
  });

  it('that fits nothing can go back while the hold runs, without what was asked for already', async () => {
    const path = 'POST reservations/5/refunds';
    const refunds = [
      { id: 8, status: 'requested' as const, amountVnd: 50_000, createdAt: AT },
      { id: 7, status: 'rejected' as const, amountVnd: 90_000, createdAt: AT },
    ];
    const { sentTo, user } = openHold(holdOf({ needsReconciliation: true, money: { ...DEPOSIT, refunds } }), {
      [path]: () => ({ body: { ...refunds[0], id: 9, amountVnd: 150_000 } }),
    });
    const send = await screen.findByRole('button', { name: 'Lập yêu cầu hoàn tiền' });
    const form = within(send.closest('form')!);
    expect(form.getByText(/^Tối đa 150.000/)).toBeInTheDocument();
    await user.click(form.getByRole('combobox', { name: /Ngân hàng nhận/ }));
    await user.click(await screen.findByRole('option', { name: 'ACB' }));
    await user.type(form.getByLabelText(/^Số tài khoản/), '0000111122');
    await user.type(form.getByLabelText(/^Tên chủ tài khoản/), 'AN NGUYEN');
    await user.type(form.getByLabelText(/^Lý do và thông tin/), 'Chuyển thừa');
    await user.click(send);
    await waitFor(() => {
      expect(sentTo(path)[0]?.body).toMatchObject({ amountVnd: 150_000 });
    });
    expect(sentTo('GET reservations/5/refund-to-source')).toHaveLength(0);
  });

  it('of a disputed hold stays where it is', async () => {
    openHold(holdOf({ needsReconciliation: true, isDisputed: true }));
    expect(await screen.findByText(/Đang có tranh chấp/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lập yêu cầu hoàn tiền' })).not.toBeInTheDocument();
  });

  it('resets the reversal form to the remaining paid amount after a partial reversal', async () => {
    let paidVnd = 200_000;
    const { user } = openHold(holdOf({ paidVnd }), {
      'GET reservations/5': () => ({ body: holdOf({ paidVnd }) }),
      'POST reservations/5/payment-reversals': () => {
        paidVnd = 150_000;
        return { body: holdOf({ paidVnd }) };
      },
    });
    const form = await unfold(user, 'Ngân hàng lấy lại tiền');
    const amount = form.getByLabelText(/^Số tiền bị lấy lại/);
    await user.clear(amount);
    await user.type(amount, '50000');
    await user.type(form.getByLabelText(/^Mã giao dịch lấy lại tiền/), 'REV-2026-01');
    await user.type(form.getByLabelText(/^Thông tin đối chiếu/), 'Sao kê trừ lại');
    await user.click(form.getByRole('checkbox'));
    await user.click(form.getByRole('button', { name: 'Ghi nhận tiền bị lấy lại' }));
    expect(await screen.findByText('Đã ghi nhận khoản tiền bị lấy lại.')).toBeInTheDocument();
    await waitFor(() => {
      expect(form.getByLabelText(/^Số tiền bị lấy lại/)).toHaveValue('150.000');
    });
    expect(form.getByLabelText(/^Mã giao dịch lấy lại tiền/)).toHaveValue('');
    expect(form.getByRole('checkbox')).not.toBeChecked();
  });
});

describe('the goods of a hold', () => {
  it('leave with an order once the customer asked for them', async () => {
    const { sentTo, user } = openHold(holdOf({ status: 'delivery_requested', deliveryMethod: 'pickup' }), {
      'POST reservations/5/confirm-delivery': () => ({ body: holdOf({ status: 'fulfilling', orderId: 21 }) }),
    });
    await user.click(await screen.findByRole('button', { name: 'Xác nhận xuất hàng, tạo đơn' }));
    await waitFor(() => {
      expect(sentTo('POST reservations/5/confirm-delivery')).toHaveLength(1);
    });
  });

  it('are kept longer, for days in the range only', async () => {
    const { sentTo, user } = openHold(holdOf(), { 'POST reservations/5/extend': () => ({ body: holdOf() }) });
    const form = await unfold(user, 'Gia hạn');
    await user.type(form.getByLabelText(/^Lý do/), 'Khách đi công tác');
    await user.type(form.getByLabelText(/^Số ngày thêm/), '366');
    await user.click(form.getByRole('button', { name: 'Gia hạn' }));
    expect(form.getByText('Từ 1 đến 365.')).toBeInTheDocument();
    await user.type(form.getByLabelText(/^Số ngày thêm/), '{Backspace}{Backspace}');
    await user.click(form.getByRole('button', { name: 'Gia hạn' }));
    await waitFor(() => {
      expect(sentTo('POST reservations/5/extend').map(({ body }) => body)).toEqual([
        { days: 3, reason: 'Khách đi công tác' },
      ]);
    });
  });

  it('go back when the customer asks to cancel', async () => {
    const { sentTo, user } = openHold(holdOf({ status: 'cancel_requested' }), {
      'POST reservations/5/cancel': () => ({ body: holdOf({ status: 'cancelled' }) }),
    });
    // Open already, because it is what the customer waits for.
    const send = await screen.findByRole('button', { name: 'Hủy giữ hàng' });
    const form = within(send.closest('form')!);
    await user.type(form.getByLabelText(/^Lý do/), 'Khách đổi ý');
    await user.click(send);
    await waitFor(() => {
      expect(sentTo('POST reservations/5/cancel')[0]?.body).toEqual({ reason: 'Khách đổi ý' });
    });
  });

  it('of an order are handled there', async () => {
    openHold(holdOf({ status: 'fulfilling', orderId: 21, isStockHeld: false }));
    expect(await screen.findByRole('link', { name: orderCode(21) })).toHaveAttribute('href', '/orders/21');
    expect(screen.queryByRole('button', { name: 'Hủy giữ hàng' })).not.toBeInTheDocument();
  });
});

describe('a dispute', () => {
  it('is settled by compliance only', async () => {
    openHold(holdOf({ isDisputed: true }));
    expect(await screen.findByText(/Cần người có quyền pháp chế/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Căn cứ giải quyết/)).not.toBeInTheDocument();
  });

  it('needs a reference of the decision', async () => {
    const { sentTo, user } = openHold(
      holdOf({ isDisputed: true, status: 'cancelled', money: NO_MONEY }),
      { 'POST reservations/5/dispute/resolve': () => ({ body: holdOf() }) },
      { scopes: ['compliance'] },
    );
    const save = await screen.findByRole('button', { name: /Ghi quyết định/ });
    await user.type(screen.getByLabelText(/^Lý do/), 'Hai bên đồng ý');
    await user.type(screen.getByLabelText(/^Căn cứ giải quyết/), 'BB-1');
    await user.click(save);
    expect(sentTo('POST reservations/5/dispute/resolve')).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Căn cứ giải quyết/), '/2026-12');
    await user.click(save);
    await waitFor(() => {
      expect(sentTo('POST reservations/5/dispute/resolve')[0]?.body).toEqual({
        ...{ legalReference: 'BB-1/2026-12', reason: 'Hai bên đồng ý' },
      });
    });
  });
});
