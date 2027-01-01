import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import { ProductHold } from '@/features/catalog/components/product-hold';
import { HoldsPage } from '@/features/holds/pages/holds-page';
import { deadlineTextOf, mainAmountOf } from '@/features/holds/utils/hold';
import { HoldRequestDialog } from '@/features/holds/components/hold-request-dialog';
import { hasOpenDialog } from '@/lib/dom/open-dialog';
import { refundableVnd } from '@/features/requests/utils/refund';
import { SessionProvider } from '@/features/session/components/session-provider';
import { PageTexts } from '@/i18n/page-texts';
import { productOf } from './fake-shop-api';
import { holdOf, holdQuoteOf, RUNNING_HOLD } from './hold-fixtures';
import { renderPage } from './render-page';
import { chooseFiles, fakeUploads } from './uploads';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn() }));
const address = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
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

const LIST = 'GET /api/v1/reservations';
const HOLD = 'GET /api/v1/reservations/5';
const LINK = 'POST /api/v1/reservations/5/payment-link';
const RECONCILE = 'POST /api/v1/reservations/5/payment/reconcile';
const DELIVERY = 'POST /api/v1/reservations/5/delivery';
const REFUND = 'POST /api/v1/reservations/5/refunds';
const QUOTE = 'POST /api/v1/reservations/quote';
const CREATE = 'POST /api/v1/reservations';
const EXPIRED_LINK = {
  ...{ qrCode: 'made-up-qr', bankBin: '970416', accountNumber: '0000000000', accountName: 'SHOP EXAMPLE' },
  ...{ amountVnd: 200_000, description: 'MUH5', checkoutUrl: 'https://pay.example/5' },
  ...{ expiresAt: '2020-01-01T00:00:00.000Z', serverTime: '2020-01-01T00:05:00.000Z' },
};
const VOUCHERS = {
  'POST /api/v1/vouchers/evaluate': {
    body: {
      ...{ ruleVersion: 'v1', rank: null, unpricedProductIds: [], options: [] },
      ...{ bestCode: 'MEMBER', bestFreeshipCode: null },
    },
  },
};

type Answers = Parameters<typeof fakeVisitorApi>[0];
const show = (page: ReactNode, answers: Answers) => {
  const api = fakeVisitorApi({
    'GET /api/v1/auth/me': { body: { user: ACCOUNT } },
    'GET /api/v1/notifications': { body: { items: [], page: 1, perPage: 50, total: 0, unreadCount: 0 } },
    ...answers,
  });
  renderPage(
    <SessionProvider>
      {page}
      <ToastHost closeLabel="Đóng" />
    </SessionProvider>,
  );
  return api;
};
const open = (hold: ReturnType<typeof holdOf> | null, answers: Answers = {}) => {
  address.search = hold ? 'hold=5' : '';
  return show(<HoldsPage locale="vi" />, { [LIST]: { body: hold ? [hold] : [] }, [HOLD]: { body: hold }, ...answers });
};
const press = async (name: string | RegExp): Promise<void> => {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  fireEvent.click(button);
};
/** The list names the same goods, so the heading alone does not tell them apart. */
const detailOf = (name: string): Promise<HTMLElement> =>
  waitFor(() => within(document.querySelector<HTMLElement>('#hold-detail')!).getByRole('heading', { name }));
const write = (label: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

beforeEach(() => {
  router.push.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the button that asks for a hold', () => {
  const button = (
    <PageTexts locale="vi" namespaces={['holdDialog', 'refusals']}>
      <ProductHold unit={productOf({ id: 10, name: 'HG Aerial' })} quantity={1} path="/san-pham/hg-aerial" />
    </PageTexts>
  );
  const answers = { ...VOUCHERS, [QUOTE]: { body: holdQuoteOf() } };

  it.each([
    ['a member', ACCOUNT],
    ['a guest', null],
  ])('waits until the page knows that it is %s', async (_who, user) => {
    show(button, { ...answers, 'GET /api/v1/auth/me': { body: { user } } });
    // Nobody has answered yet who is here.
    fireEvent.click(screen.getByRole('button', { name: /^Đặt cọc giữ hàng/ }));
    if (user) expect(await screen.findByRole('dialog')).toHaveTextContent('HG Aerial');
    await waitFor(() => {
      expect(router.push.mock.calls).toEqual(user ? [] : [['/auth/signin?redirect=%2Fsan-pham%2Fhg-aerial']]);
    });
  });

  it('moves focus into StoreDialog, marks it open, and returns focus on close', async () => {
    show(button, answers);
    const trigger = screen.getByRole('button', { name: /^Đặt cọc giữ hàng/ });
    await waitFor(() => {
      expect(trigger).toBeEnabled();
    });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(hasOpenDialog()).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(hasOpenDialog()).toBe(false);
    expect(trigger).toHaveFocus();
  });
});

describe('the dialog that asks for a hold', () => {
  const onClose = vi.fn();
  const openDialog = (answers: Answers) =>
    show(
      <PageTexts locale="vi" namespaces={['holdDialog', 'refusals']}>
        <HoldRequestDialog
          productId={10}
          quantity={2}
          productName="HG Aerial"
          productImage={null}
          unitPriceVnd={500_000}
          onClose={onClose}
        />
      </PageTexts>,
      { ...VOUCHERS, ...answers },
    );
  const accept = async (): Promise<void> => {
    fireEvent.click(await screen.findByRole('checkbox', { name: /Tôi đã đọc/ }));
  };

  it('shows the deposit of the server with the best code, and sends what was shown', async () => {
    const { callsOf } = openDialog({
      [QUOTE]: { body: holdQuoteOf() },
      [CREATE]: { status: 201, body: holdOf({ id: 6 }) },
    });
    expect((await screen.findAllByText('180.000 ₫')).length).toBe(2);
    expect(screen.getByText('Số lượng 2 · 500.000 ₫')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /MEMBER/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo yêu cầu giữ hàng' })).toBeDisabled();

    await accept();
    await press('Tạo yêu cầu giữ hàng');
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/reservations?hold=6');
    });
    expect(onClose).toHaveBeenCalled();
    expect(callsOf(QUOTE)).toEqual([{ productId: 10, quantity: 2, couponCode: 'MEMBER' }]);
    expect(callsOf(CREATE)).toEqual([
      {
        ...{ productId: 10, quantity: 2, couponCode: 'MEMBER', expectedTotalVnd: 900_000, termsAccepted: true },
        ...{ termsVersion: 'hold-deposit-2026-10-28', requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) },
      },
    ]);
  });

  it('sends no code that does not count, and asks for the price again after a refusal', async () => {
    const quotes = [
      holdQuoteOf(),
      holdQuoteOf({ voucherRefusal: 'MINIMUM_ORDER', discountVnd: 0, totalVnd: 1_000_000 }),
    ];
    const { callsOf } = openDialog({
      [QUOTE]: () => ({ body: quotes.shift() ?? holdQuoteOf({ discountVnd: 0, totalVnd: 950_000 }) }),
      [CREATE]: refusal(409, 'PRICE_CHANGED'),
    });
    await press(/MEMBER/);
    write('Nhập mã ưu đãi', 'cu');
    await press('Áp dụng');
    expect(await screen.findByRole('alert')).toHaveTextContent('CU');
    expect(callsOf(QUOTE).at(-1)).toEqual({ productId: 10, quantity: 2, couponCode: 'CU' });

    await accept();
    await press('Tạo yêu cầu giữ hàng');
    expect((await screen.findAllByText('950.000 ₫')).length).toBeGreaterThan(0);
    expect(callsOf(CREATE)).toEqual([expect.objectContaining({ couponCode: null, expectedTotalVnd: 1_000_000 })]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('takes no request for goods that cannot be held', async () => {
    openDialog({ [QUOTE]: { body: holdQuoteOf({ canBeHeld: false }) } });
    await accept();
    expect(screen.getByRole('button', { name: 'Tạo yêu cầu giữ hàng' })).toBeDisabled();
  });
});

describe('the holds of a customer', () => {
  it('shows who is not signed in how it works', async () => {
    open(null, { 'GET /api/v1/auth/me': refusal(401, 'signed_out') });
    expect(await screen.findByRole('link', { name: /Đăng nhập/ })).toHaveAttribute(
      'href',
      expect.stringContaining('/auth/signin?redirect='),
    );
  });

  it('opens the hold that is chosen in the list', async () => {
    const other = holdOf({ id: 4, productName: 'MG Barbatos', ...RUNNING_HOLD });
    open(null, { [LIST]: { body: [holdOf(), other] }, 'GET /api/v1/reservations/4': { body: other } });
    await press(/MG Barbatos/);
    expect(await detailOf('MG Barbatos')).toBeInTheDocument();
  });

  it('opens a QR code for the smallest deposit', async () => {
    const link = {
      ...{ qrCode: 'made-up-qr', bankBin: '970416', accountNumber: '0000000000', accountName: 'SHOP EXAMPLE' },
      ...{ amountVnd: 200_000, description: 'MUH5', checkoutUrl: 'https://pay.example/5' },
      ...{ expiresAt: '2030-01-01T00:00:00.000Z', serverTime: '2029-12-31T23:50:00.000Z' },
    };
    const { callsOf } = open(holdOf(), { [LINK]: { body: link } });
    expect(await screen.findByRole('spinbutton')).toHaveValue(200_000);
    expect(screen.getByRole('spinbutton')).toHaveAttribute('max', '1000000');
    await press('Tạo QR thanh toán');
    expect(await screen.findByText(/MUH5/)).toBeInTheDocument();
    expect(callsOf(LINK)).toEqual([{ amountVnd: 200_000, locale: 'vi' }]);
  });

  it('lets the customer create a new QR when the hold QR expires and prevents double creation', async () => {
    const { callsOf } = open(holdOf(), { [LINK]: { body: EXPIRED_LINK }, [RECONCILE]: { body: holdOf() } });
    const form = (await screen.findByRole('button', { name: 'Tạo QR thanh toán' })).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(await screen.findByText('Mã QR đã hết hạn. Hãy tạo mã QR mới để tiếp tục.')).toBeInTheDocument();
    expect(callsOf(LINK)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Tạo mã QR mới' }));
    expect(await screen.findByRole('button', { name: 'Tạo QR thanh toán' })).toBeInTheDocument();
    expect(callsOf(RECONCILE)).toHaveLength(1);
  });

  it('keeps polling after the QR expires and shows money that arrives late', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const paid = holdOf({ ...RUNNING_HOLD, status: 'PAID_IN_FULL', paidVnd: 1_000_000, remainingVnd: 0 });
    const { callsOf } = open(holdOf(), { [LINK]: { body: EXPIRED_LINK }, [RECONCILE]: { body: paid } });
    const form = (await screen.findByRole('button', { name: 'Tạo QR thanh toán' })).closest('form')!;
    fireEvent.submit(form);
    expect(await screen.findByText('Mã QR đã hết hạn. Hãy tạo mã QR mới để tiếp tục.')).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(5000);
    expect(await screen.findByText('#5 · Đã trả đủ')).toBeInTheDocument();
    expect(callsOf(RECONCILE)).toHaveLength(1);
    expect(screen.queryByText('Mã QR đã hết hạn. Hãy tạo mã QR mới để tiếp tục.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tạo QR thanh toán' })).not.toBeInTheDocument();
  });

  it('checks payment before offering a new QR and creates no second link when money has come', async () => {
    const paid = holdOf({ ...RUNNING_HOLD, status: 'PAID_IN_FULL', paidVnd: 1_000_000, remainingVnd: 0 });
    const { callsOf } = open(holdOf(), { [LINK]: { body: EXPIRED_LINK }, [RECONCILE]: { body: paid } });
    const form = (await screen.findByRole('button', { name: 'Tạo QR thanh toán' })).closest('form')!;
    fireEvent.submit(form);
    expect(await screen.findByText('Mã QR đã hết hạn. Hãy tạo mã QR mới để tiếp tục.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tạo mã QR mới' }));
    expect(await screen.findByText('#5 · Đã trả đủ')).toBeInTheDocument();
    expect(callsOf(RECONCILE)).toHaveLength(1);
    expect(callsOf(LINK)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Tạo QR thanh toán' })).not.toBeInTheDocument();
  });

  it('keeps the expired QR state and shows the refusal when checking payment fails', async () => {
    const { callsOf } = open(holdOf(), {
      [LINK]: { body: EXPIRED_LINK },
      [RECONCILE]: refusal(503, 'PAYMENT_UNAVAILABLE'),
    });
    const form = (await screen.findByRole('button', { name: 'Tạo QR thanh toán' })).closest('form')!;
    fireEvent.submit(form);
    expect(await screen.findByText('Mã QR đã hết hạn. Hãy tạo mã QR mới để tiếp tục.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tạo mã QR mới' }));
    expect(await screen.findByText(/^Chưa mở được thanh toán/)).toBeInTheDocument();
    expect(callsOf(RECONCILE)).toHaveLength(1);
    expect(screen.getByText('Mã QR đã hết hạn. Hãy tạo mã QR mới để tiếp tục.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo mã QR mới' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Tạo QR thanh toán' })).not.toBeInTheDocument();
  });

  it('shows an error alert with retry when loading holds fails', async () => {
    let isFailed = true;
    open(null, {
      [LIST]: () => (isFailed ? refusal(500, 'SERVER_ERROR') : { body: [holdOf()] }),
    });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.queryByText('Bộ sưu tập bắt đầu từ một mô hình.')).not.toBeInTheDocument();
    isFailed = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: /HG Aerial/ })).toBeInTheDocument();
  });

  it('names the next deposit and the memo when the customer pays by hand', async () => {
    open(holdOf({ ...RUNNING_HOLD, isOnlinePayment: false }));
    expect(await screen.findByText('GH5')).toBeInTheDocument();
    expect(screen.getByText('Số tiền nên chuyển lần này: 200.000 ₫')).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  });

  it('asks for the delivery, and takes the wish back', async () => {
    const recipient = {
      ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', city: 'Thành phố Hồ Chí Minh' },
      ...{ ward: null, district: null, note: 'Buổi sáng', meeting: null },
    };
    const { callsOf } = open(holdOf(RUNNING_HOLD), {
      [DELIVERY]: {
        body: holdOf({ ...RUNNING_HOLD, status: 'delivery_requested', deliveryMethod: 'delivery', recipient }),
      },
      'POST /api/v1/reservations/5/cancel-delivery': { body: holdOf(RUNNING_HOLD) },
    });
    const form = (await screen.findByRole('button', { name: 'Gửi yêu cầu nhận hàng' })).closest('form')!;
    const wish = { recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', note: 'Buổi sáng' };
    for (const [name, value] of Object.entries({ ...wish, city: 'Thành phố Hồ Chí Minh' }))
      fireEvent.change(form.querySelector(`[name="${name}"]`)!, { target: { value } });
    fireEvent.submit(form);
    expect(await screen.findByText('Thu khi nhận hàng (COD): 800.000 ₫')).toBeInTheDocument();
    expect(callsOf(DELIVERY)).toEqual([
      { deliveryMethod: 'delivery', recipient: { ...wish, city: 'Thành phố Hồ Chí Minh' } },
    ]);
    await press('Hủy yêu cầu nhận chưa xác nhận');
    expect(await screen.findByRole('button', { name: 'Gửi yêu cầu nhận hàng' })).toBeInTheDocument();
  });

  it('asks to collect the goods at the shop, at a time the shop can keep', async () => {
    const recipient = {
      ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '2 Lê Lợi', city: 'Đà Nẵng' },
      ...{ ward: null, district: null, note: null },
    };
    const meeting = { date: '2030-01-05', slot: '12-15' as const, note: null };
    const { callsOf } = open(holdOf(RUNNING_HOLD), {
      'GET /api/v1/shipping/showroom': {
        body: { showroom: { name: 'Model Universe', address: '2 Lê Lợi', city: 'Đà Nẵng', leadHours: 24 } },
      },
      [DELIVERY]: {
        body: holdOf({
          ...{ ...RUNNING_HOLD, status: 'delivery_requested', deliveryMethod: 'pickup' },
          recipient: { ...recipient, meeting },
        }),
      },
    });
    const form = (await screen.findByRole('button', { name: 'Gửi yêu cầu nhận hàng' })).closest('form')!;
    fireEvent.change(within(form).getByRole('combobox'), { target: { value: 'pickup' } });
    expect(await within(form).findByText('2 Lê Lợi, Đà Nẵng')).toBeInTheDocument();
    expect(form.querySelector('[name="address"]')).toBeNull();
    fireEvent.change(form.querySelector('[name="recipientName"]')!, { target: { value: 'An Nguyễn' } });
    fireEvent.change(form.querySelector('[name="phone"]')!, { target: { value: '0900000001' } });
    fireEvent.click(within(form).getAllByRole('radio', { name: /\d\d\/\d\d/ })[2]!);
    fireEvent.click(within(form).getByRole('radio', { name: '12h – 15h' }));
    fireEvent.submit(form);
    expect(await screen.findByText('Lịch hẹn đến shop: 05/01/2030, 12h – 15h.')).toBeInTheDocument();
    expect(callsOf(DELIVERY)).toEqual([
      {
        deliveryMethod: 'pickup',
        recipient: { recipientName: 'An Nguyễn', phone: '0900000001' },
        meeting: { date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/), slot: '12-15' },
      },
    ]);
  });

  it('asks the shop to cancel a paid hold, with the reason', async () => {
    const { callsOf } = open(holdOf(RUNNING_HOLD), {
      'POST /api/v1/reservations/5/cancel': { body: holdOf({ ...RUNNING_HOLD, status: 'cancel_requested' }) },
    });
    await detailOf('HG Aerial');
    write('Lý do bạn muốn hủy', 'Đổi ý');
    await press('Hủy giữ hàng');
    expect(await screen.findByText(/Shop đang xét yêu cầu huỷ.*200\.000 ₫/)).toBeInTheDocument();
    expect(callsOf('POST /api/v1/reservations/5/cancel')).toEqual([{ reason: 'Đổi ý' }]);
  });

  it('adds a photo of the transfer to the hold', async () => {
    const photo = { id: 31, originalName: 'bien-lai.png' };
    const { callsOf } = open(holdOf(), {
      ...fakeUploads(),
      'POST /api/v1/reservations/5/evidence': {
        body: holdOf({ evidence: [{ ...photo, createdAt: '2026-12-24T03:00:00.000Z' }] as never }),
      },
    });
    await detailOf('HG Aerial');
    await chooseFiles(screen.getByLabelText(/^Tải chứng từ thanh toán/), 1);
    expect(await screen.findByRole('link', { name: 'bien-lai.png' })).toBeInTheDocument();
    expect(callsOf('POST /api/v1/reservations/5/evidence')).toEqual([{ evidenceIds: [40] }]);
  });

  it('asks for the deposit of an ended hold back, to the account of the customer', async () => {
    const { callsOf } = open(holdOf({ ...RUNNING_HOLD, status: 'cancelled', unresolvedDepositVnd: 200_000 }), {
      [REFUND]: refusal(409, 'HOLD_UNDER_REVIEW'),
    });
    await detailOf('HG Aerial');
    fireEvent.change(document.querySelector('select')!, { target: { value: '970436' } });
    write(/Số tài khoản/, '0000000000');
    write(/chủ tài khoản/i, 'AN NGUYEN');
    write(/lý do hoàn tiền/, 'Đã hủy');
    await press('Gửi yêu cầu hoàn tiền');
    expect(await screen.findByText(/Shop đang đối soát lượt giữ này nên chưa thực hiện được/)).toBeInTheDocument();
    expect(callsOf(REFUND)).toEqual([
      expect.objectContaining({
        reason: 'Đã hủy',
        account: { bank: '970436', number: '0000000000', holder: 'AN NGUYEN' },
      }),
    ]);
  });
});

describe('what a hold says about itself', () => {
  it.each([
    [holdOf(), 'remaining', 1_000_000],
    [holdOf({ status: 'cancel_requested', paidVnd: 200_000 }), 'confirmedMoney', 200_000],
    [holdOf({ status: 'expired', unresolvedDepositVnd: 200_000 }), 'customerPendingReconcile', 200_000],
    [holdOf({ status: 'cancelled' }), 'holdTotal', 1_000_000],
    [holdOf({ status: 'fulfilling', orderId: 21, paidVnd: 200_000 }), 'paidAtHold', 200_000],
  ])('%#: names the amount that matters', (hold, label, amountVnd) => {
    expect(mainAmountOf(hold)).toEqual({ label, amountVnd });
  });

  it('has a date only while time counts', () => {
    expect(deadlineTextOf(holdOf(RUNNING_HOLD))).toBeNull();
    expect(deadlineTextOf(holdOf())).toBe('notStarted');
    expect(deadlineTextOf(holdOf({ ...RUNNING_HOLD, status: 'PAID_IN_FULL' }))).toBe('status.PAID_IN_FULL');
    expect(deadlineTextOf(holdOf({ status: 'completed', orderId: 21 }))).toBe('movedToOrder');
    expect(deadlineTextOf(holdOf({ status: 'cancelled', orderId: 21 }))).toBe('holdEnded');
  });

  it('offers back only money that is not on its way already', () => {
    const refund = { id: 1, amountVnd: 50_000, createdAt: '2026-12-24T03:00:00.000Z' };
    const refunds = [
      { ...refund, status: 'approved' },
      { ...refund, status: 'rejected' },
    ] as const;
    expect(refundableVnd(200_000, refunds)).toBe(150_000);
    expect(refundableVnd(20_000, refunds)).toBe(0);
  });
});
