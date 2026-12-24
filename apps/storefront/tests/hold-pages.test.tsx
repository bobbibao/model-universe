import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '@mu/ui';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReservationsPage from '@/app/[locale]/reservations/page';
import { deadlineTextOf, mainAmountOf } from '@/features/holds/hold';
import { refundableVnd } from '@/features/requests/refund';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { stubShopApi } from './fake-shop-api';
import { holdOf, holdQuoteOf, RUNNING_HOLD } from './hold-fixtures';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404');
  },
}));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/reservations',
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
const HOLD = 'GET /api/v1/reservations/5';
const QUOTE = 'POST /api/v1/reservations/quote';
const CREATE = 'POST /api/v1/reservations';
const VOUCHERS = {
  'POST /api/v1/vouchers/evaluate': {
    body: {
      ruleVersion: 'v1',
      rank: null,
      unpricedProductIds: [],
      options: [],
      bestCode: 'MEMBER',
      bestFreeshipCode: null,
    },
  },
};
const HOME = {
  ...{ id: 3, label: 'Nhà', version: 1, delivery: null },
  shipping: {
    ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', ward: 'Phường Bến Nghé' },
    ...{ district: null, city: 'Thành phố Hồ Chí Minh', note: null },
  },
};

const open = async (search: Record<string, string>, answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const page = await ReservationsPage({
    params: Promise.resolve({ locale: 'vi' }),
    searchParams: Promise.resolve(search),
  });
  const api = fakeVisitorApi({ ...SIGNED_IN, ...answers });
  renderPage(
    <ToastProvider>
      <SessionProvider>{page}</SessionProvider>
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
const write = (label: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

beforeEach(() => {
  vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
  stubShopApi();
  router.push.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('asking for a hold', () => {
  it('shows the deposit of the server with the best code, and sends what was shown', async () => {
    const { callsOf } = await open(
      { product: '10', quantity: '2' },
      { ...VOUCHERS, [QUOTE]: { body: holdQuoteOf() }, [CREATE]: { status: 201, body: holdOf({ id: 6 }) } },
    );
    expect((await screen.findAllByText('180.000 ₫')).length).toBe(2);
    expect(screen.getByText('Ưu đãi MEMBER')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /630\.000.*70%.*45 ngày/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo yêu cầu giữ hàng' })).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi đã đọc/ }));
    await press('Tạo yêu cầu giữ hàng');
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/reservations?hold=6');
    });
    expect(callsOf(QUOTE)).toEqual([{ productId: 10, quantity: 2, couponCode: 'MEMBER' }]);
    expect(callsOf(CREATE)).toEqual([
      {
        ...{ productId: 10, quantity: 2, couponCode: 'MEMBER', expectedTotalVnd: 900_000, termsAccepted: true },
        ...{ termsVersion: 'hold-deposit-2026-10-28', requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) },
      },
    ]);
  });

  it('takes no code that does not count, and asks for the price again after a refusal', async () => {
    const quotes = [
      holdQuoteOf(),
      holdQuoteOf({ voucherRefusal: 'MINIMUM_ORDER', discountVnd: 0, totalVnd: 1_000_000 }),
      holdQuoteOf({ discountVnd: 0, totalVnd: 1_000_000 }),
    ];
    const { callsOf } = await open(
      { product: '10' },
      {
        ...VOUCHERS,
        [QUOTE]: () => ({ body: quotes.shift() ?? holdQuoteOf({ discountVnd: 50_000, totalVnd: 950_000 }) }),
        [CREATE]: refusal(409, 'PRICE_CHANGED'),
      },
    );
    await screen.findAllByText('900.000 ₫');
    write('Mã ưu đãi', 'cu');
    await press('Áp dụng');
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa đạt giá trị tối thiểu của mã CU.');
    expect(callsOf(QUOTE).at(-1)).toEqual({ productId: 10, quantity: 1, couponCode: 'CU' });

    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi đã đọc/ }));
    expect(screen.getByRole('button', { name: 'Tạo yêu cầu giữ hàng' })).toBeDisabled();
    write('Mã ưu đãi', '');
    await press('Áp dụng');
    await press('Tạo yêu cầu giữ hàng');
    expect(await screen.findByText(/Giá vừa thay đổi/)).toBeInTheDocument();
    expect((await screen.findAllByText('950.000 ₫')).length).toBeGreaterThan(0);
  });

  it('knows no product that the shop does not sell', async () => {
    await expect(open({ product: '99' }, {})).rejects.toThrow('404');
  });
});

describe('the holds of a customer', () => {
  it('lists them with what they wait for', async () => {
    await open(
      {},
      {
        'GET /api/v1/reservations': {
          body: [holdOf(), holdOf({ id: 4, ...RUNNING_HOLD }), holdOf({ id: 3, status: 'completed', orderId: 21 })],
        },
      },
    );
    expect(await screen.findByRole('link', { name: 'Mở lượt giữ hàng #5' })).toHaveTextContent('Chuyển cọc');
    expect(screen.getByRole('link', { name: 'Mở lượt giữ hàng #4' })).toHaveAttribute('href', '/reservations?hold=4');
    expect(screen.getByText(/^Giữ đến .*03\/01\/2027/)).toBeInTheDocument();
    expect(screen.getByText(/thanh toán theo đơn #21/)).toBeInTheDocument();
  });

  it('opens a QR code for the smallest deposit', async () => {
    const link = {
      ...{ qrCode: 'made-up-qr', bankBin: '970416', accountNumber: '0000000000', accountName: 'SHOP EXAMPLE' },
      ...{ amountVnd: 200_000, description: 'MUH5', checkoutUrl: 'https://pay.example/5' },
      ...{ expiresAt: '2030-01-01T00:00:00.000Z', serverTime: '2029-12-31T23:50:00.000Z' },
    };
    const { callsOf } = await open(
      { hold: '5' },
      { [HOLD]: { body: holdOf() }, 'POST /api/v1/reservations/5/payment-link': { body: link } },
    );
    expect(await screen.findByLabelText(/Số tiền chuyển lần này/)).toHaveValue('200.000');
    write(/Số tiền chuyển lần này/, '2000000');
    await press('Tạo mã QR');
    expect(await screen.findByText(/từ 1 ₫ đến 1\.000\.000 ₫/)).toBeInTheDocument();
    write(/Số tiền chuyển lần này/, '200000');
    await press('Tạo mã QR');
    expect(await screen.findByText('MUH5')).toBeInTheDocument();
    expect(callsOf('POST /api/v1/reservations/5/payment-link')).toEqual([{ amountVnd: 200_000, locale: 'vi' }]);
  });

  it('names the next deposit and the memo when the customer pays by hand', async () => {
    await open({ hold: '5' }, { [HOLD]: { body: holdOf({ ...RUNNING_HOLD, isOnlinePayment: false }) } });
    const section = await screen.findByRole('region', { name: 'Chuyển khoản cho shop' });
    expect(within(section).getByText('GH5')).toBeInTheDocument();
    expect(within(section).getByText('200.000 ₫')).toBeInTheDocument();
    expect(within(section).getByText(/Shop sẽ gửi số tài khoản/)).toBeInTheDocument();
    expect(screen.queryByText('A note of the system.')).not.toBeInTheDocument();
  });

  it('asks for the delivery to an address of the account', async () => {
    const asked = holdOf({
      ...RUNNING_HOLD,
      ...{ status: 'delivery_requested', deliveryMethod: 'pickup', recipient: { ...HOME.shipping, note: 'Buổi sáng' } },
    });
    const { callsOf } = await open(
      { hold: '5' },
      {
        [HOLD]: { body: holdOf(RUNNING_HOLD) },
        'GET /api/v1/addresses': { body: [HOME] },
        'GET /api/v1/shipping/config': { body: { hasAreas: false, codLimitVnd: 1, mapStyleUrl: null } },
        'GET /api/v1/shipping/showroom': { body: { showroom: null } },
        'POST /api/v1/reservations/5/delivery': { body: asked },
        'POST /api/v1/reservations/5/cancel-delivery': { body: holdOf(RUNNING_HOLD) },
      },
    );
    fireEvent.click(await screen.findByRole('radio', { name: /Nhận trực tiếp/ }));
    write('Ghi chú nhận hàng', 'Buổi sáng');
    await press('Gửi yêu cầu nhận hàng');
    expect(await screen.findByText(/Trả khi nhận hàng: 800\.000 ₫/)).toBeInTheDocument();
    expect(callsOf('POST /api/v1/reservations/5/delivery')).toEqual([
      { deliveryMethod: 'pickup', recipient: { ...HOME.shipping, note: 'Buổi sáng' } },
    ]);
    await press('Hủy yêu cầu nhận hàng');
    expect(await screen.findByRole('radio', { name: /Nhận trực tiếp/ })).toBeInTheDocument();
  });

  it('asks the shop to cancel a paid hold, with the reason', async () => {
    const { callsOf } = await open(
      { hold: '5' },
      {
        [HOLD]: { body: holdOf({ ...RUNNING_HOLD, isDisputed: true }) },
        'POST /api/v1/reservations/5/cancel': {
          body: holdOf({ ...RUNNING_HOLD, isDisputed: true, status: 'cancel_requested' }),
        },
      },
    );
    await press('Hủy giữ hàng');
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('button', { name: 'Hủy giữ hàng' })).toBeDisabled();
    write(/Lý do bạn muốn hủy/, 'Đổi ý');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy giữ hàng' }));
    expect(await screen.findByText(/Shop đang xét yêu cầu hủy\. Khoản cọc 200\.000 ₫/)).toBeInTheDocument();
    expect(callsOf('POST /api/v1/reservations/5/cancel')).toEqual([{ reason: 'Đổi ý' }]);
  });

  it('asks for the deposit of an ended hold back, to the account of the customer', async () => {
    const ended = { ...RUNNING_HOLD, status: 'cancelled', unresolvedDepositVnd: 200_000 } as const;
    const { callsOf } = await open(
      { hold: '5' },
      {
        [HOLD]: { body: holdOf(ended) },
        'POST /api/v1/reservations/5/refunds': refusal(409, 'HOLD_UNDER_REVIEW'),
      },
    );
    await press('Yêu cầu hoàn tiền');
    await press('Gửi yêu cầu hoàn tiền');
    expect(await screen.findByText(/Hãy điền đủ ngân hàng/)).toBeInTheDocument();
    fireEvent.change(document.querySelector('select')!, { target: { value: '970436' } });
    write(/Số tài khoản/, '0000 0000-00');
    write(/Tên chủ tài khoản/, 'AN NGUYEN');
    write(/Lý do hoàn tiền/, 'Đã hủy');
    await press('Gửi yêu cầu hoàn tiền');
    expect(await screen.findByText(/Shop đang đối soát lượt giữ này nên chưa thực hiện được/)).toBeInTheDocument();
    expect(callsOf('POST /api/v1/reservations/5/refunds')).toEqual([
      {
        ...{ amountVnd: 200_000, reason: 'Đã hủy' },
        account: { bank: '970436', number: '0000000000', holder: 'AN NGUYEN' },
      },
    ]);
  });

  it('says when a hold is not one of this customer', async () => {
    await open({ hold: '5' }, { [HOLD]: { status: 404, body: { error: 'Not found.', code: 'not_found' } } });
    expect(await screen.findByText(/Không tìm thấy lượt giữ hàng này/)).toBeInTheDocument();
  });
});

describe('what a hold says about itself', () => {
  it.each([
    [holdOf(), 'remaining', 1_000_000],
    [holdOf({ status: 'cancel_requested', paidVnd: 200_000 }), 'paid', 200_000],
    [holdOf({ status: 'expired', unresolvedDepositVnd: 200_000 }), 'depositInReview', 200_000],
    [holdOf({ status: 'cancelled' }), 'holdValue', 1_000_000],
    [holdOf({ status: 'fulfilling', orderId: 21, paidVnd: 200_000 }), 'paidWhileHeld', 200_000],
  ])('%#: names the amount that matters', (hold, label, amountVnd) => {
    expect(mainAmountOf(hold)).toEqual({ label, amountVnd });
  });

  it('has a date only while time counts', () => {
    expect(deadlineTextOf(holdOf(RUNNING_HOLD))).toBeNull();
    expect(deadlineTextOf(holdOf())).toBe('notStarted');
    expect(deadlineTextOf(holdOf({ ...RUNNING_HOLD, status: 'PAID_IN_FULL' }))).toBe('noDeadline');
    expect(deadlineTextOf(holdOf({ status: 'cancelled', orderId: 21 }))).toBe('ended');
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
