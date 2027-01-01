import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderHistoryPage from '@/app/[locale]/order-history/page';
import type { Order } from '@/features/orders/utils/order';
import type { OrderReturns, ReturnCase } from '@/features/returns/utils/return';
import { SessionProvider } from '@/features/session/components/session-provider';
import { orderOf, ordersOf, returnOf } from './checkout-fixtures';
import { renderPage } from './render-page';
import { fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/order-history',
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

const REQUEST = 'POST /api/v1/returns';
const DECIDE = 'POST /api/v1/returns/5/decision';
const STORAGE = 'PUT /made-up-storage/a';

const caseOf = (values: Partial<ReturnCase> = {}): ReturnCase => ({
  ...returnOf(),
  ...{ evidence: [], events: [] },
  ...values,
});
const OFFERED = caseOf({
  ...{ status: 'RECEIVED', resolutionStatus: 'offered', resolutionVersion: 1 },
  resolutionTerms: { outcome: 'partial_refund', details: 'Hoàn một phần vì hộp móp.', refundVnd: 150_000 },
});

const show = async (values: Partial<Order>, answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const api = fakeVisitorApi({ ...ordersOf(orderOf(values)), ...answers });
  const page = await OrderHistoryPage({
    params: Promise.resolve({ locale: 'vi' }),
    searchParams: Promise.resolve({ order: '21' }),
  });
  renderPage(<SessionProvider>{page}</SessionProvider>);
  return api;
};
const returnsOf = (values: Partial<OrderReturns> = {}) => ({
  'GET /api/v1/returns/orders/21': {
    body: {
      ...{ refusal: null, deadline: '2027-01-25T03:00:00.000Z' },
      ...{ lines: [{ orderItemId: 1, returnable: 2 }], returns: [], ...values },
    },
  },
});

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  vi.useFakeTimers({ now: new Date('2026-12-26T03:00:00.000Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the returns of an order', () => {
  it('sends the models, the reasons and the video', async () => {
    const { callsOf } = await show(
      { status: 'DELIVERED' },
      {
        ...returnsOf(),
        'POST /api/v1/uploads': {
          status: 201,
          body: {
            ...{ uploadId: '4b0f3f0e-0000-4000-8000-000000000001', url: 'https://files.example/made-up-storage/a' },
            ...{ headers: { 'Content-Type': 'video/mp4' }, expiresAt: '2026-12-26T03:05:00.000Z' },
          },
        },
        [STORAGE]: {},
        'POST /api/v1/uploads/4b0f3f0e-0000-4000-8000-000000000001/complete': { status: 201, body: { id: 40 } },
        [REQUEST]: { status: 201, body: caseOf() },
      },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi yêu cầu hỗ trợ' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Hỗ trợ · Đơn MU21' }));
    const send = (): void => {
      fireEvent.click(dialog.getByRole('button', { name: 'Gửi' }));
    };

    send();
    expect(dialog.getByRole('alert')).toHaveTextContent('Chọn ít nhất một mô hình.');
    fireEvent.change(dialog.getByLabelText(/^Số lượng/), { target: { value: '1' } });
    send();
    expect(dialog.getByRole('alert')).toHaveTextContent('Chọn lý do cho từng mô hình đã chọn.');
    fireEvent.change(dialog.getByLabelText('Lý do'), { target: { value: 'defective' } });
    send();
    expect(dialog.getByRole('alert')).toHaveTextContent('Vui lòng tải lên video mở hàng cho thấy lỗi.');

    const input = dialog.getByLabelText(/^Video mở hàng/);
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] } });
    expect(await dialog.findByRole('alert')).toHaveTextContent('Hãy chọn video MP4');
    fireEvent.change(input, { target: { files: [new File(['x'], 'mo-hang.mp4', { type: 'video/mp4' })] } });
    expect(await dialog.findByText(/^mo-hang\.mp4/)).toBeInTheDocument();
    send();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(callsOf(STORAGE)).toHaveLength(1);
    expect(callsOf(REQUEST)).toEqual([
      {
        ...{ orderId: 21, note: null, evidenceIds: [40] },
        lines: [{ orderItemId: 1, quantity: 1, reason: 'defective' }],
      },
    ]);
  });

  it('answers the offer the customer read, and shows a newer one', async () => {
    let current = OFFERED;
    const { callsOf } = await show(
      { status: 'DELIVERED' },
      {
        ...returnsOf({ returns: [OFFERED] }),
        'GET /api/v1/returns/5': () => ({ body: current }),
        [DECIDE]: (body) => {
          if ((body as { expectedVersion: number }).expectedVersion === 2)
            return { body: caseOf({ ...current, resolutionStatus: 'accepted' }) };
          const terms = { outcome: 'full_refund', details: 'Hoàn đủ.', refundVnd: 450_000 } as const;
          current = caseOf({ ...OFFERED, resolutionVersion: 2, resolutionTerms: terms });
          return refusal(409, 'VERSION_CONFLICT');
        },
      },
    );
    const accept = (): void => {
      fireEvent.click(screen.getByRole('button', { name: 'Đồng ý đúng phương án này' }));
    };
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    expect(await screen.findByText('150.000 ₫')).toBeInTheDocument();
    accept();
    expect(await screen.findByText('450.000 ₫')).toBeInTheDocument();
    expect(await screen.findByText(/^Shop vừa thay đổi phương án/)).toBeInTheDocument();
    accept();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Đồng ý đúng phương án này' })).not.toBeInTheDocument();
    });
    expect(callsOf(DECIDE)).toEqual([
      { decision: 'accepted', expectedVersion: 1 },
      { decision: 'accepted', expectedVersion: 2 },
    ]);
  });

  it('takes no request once the time is over, and says where the shop still helps', async () => {
    await show(
      { status: 'DELIVERED', deliveredAt: '2026-12-25T02:00:00.000Z' },
      returnsOf({ refusal: 'window_ended' }),
    );
    expect(await screen.findByText(/^Đã hết hạn gửi yêu cầu trên web/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zalo' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/zalo\.me/),
    );
    expect(screen.getByRole('link', { name: 'Messenger' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Quay video mở hàng' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi yêu cầu hỗ trợ' })).not.toBeInTheDocument();
  });

  it('shows an error with retry when loading order returns fails', async () => {
    let isFailed = true;
    await show(
      { status: 'DELIVERED' },
      {
        'GET /api/v1/returns/orders/21': () =>
          isFailed ? refusal(500, 'SERVER_ERROR') : returnsOf()['GET /api/v1/returns/orders/21'],
      },
    );
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    isFailed = false;
    fireEvent.click(retry);
    expect(await screen.findByRole('button', { name: 'Gửi yêu cầu hỗ trợ' })).toBeInTheDocument();
  });

  it('sends the customer to sign in when loading order returns answers 401', async () => {
    await show(
      { status: 'DELIVERED' },
      { 'GET /api/v1/returns/orders/21': { status: 401, body: { error: 'Expired', code: 'unauthorized' } } },
    );
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/auth/signin?redirect=%2Forder-history');
    });
  });

  it('sends only one return request when submitted twice', async () => {
    const { callsOf } = await show(
      { status: 'DELIVERED' },
      {
        ...returnsOf(),
        'POST /api/v1/uploads': {
          status: 201,
          body: {
            ...{ uploadId: '4b0f3f0e-0000-4000-8000-000000000001', url: 'https://files.example/made-up-storage/a' },
            ...{ headers: { 'Content-Type': 'video/mp4' }, expiresAt: '2026-12-26T03:05:00.000Z' },
          },
        },
        [STORAGE]: {},
        'POST /api/v1/uploads/4b0f3f0e-0000-4000-8000-000000000001/complete': { status: 201, body: { id: 40 } },
        [REQUEST]: { status: 201, body: caseOf() },
      },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi yêu cầu hỗ trợ' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Hỗ trợ · Đơn MU21' }));
    fireEvent.change(dialog.getByLabelText(/^Số lượng/), { target: { value: '1' } });
    fireEvent.change(dialog.getByLabelText('Lý do'), { target: { value: 'defective' } });
    fireEvent.change(dialog.getByLabelText(/^Video mở hàng/), {
      target: { files: [new File(['x'], 'mo-hang.mp4', { type: 'video/mp4' })] },
    });
    expect(await dialog.findByText(/^mo-hang\.mp4/)).toBeInTheDocument();
    const form = dialog.getByRole('button', { name: 'Gửi' }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(callsOf(REQUEST)).toHaveLength(1);
  });
});

describe('the visit to the shop', () => {
  const requested = {
    ...{ address: '1 Đường Thử', city: 'Thành phố Hồ Chí Minh', date: '2026-12-28', slot: '09-12', note: null },
  };
  const meeting = {
    ...{ status: 'APPOINTMENT_CONFIRMED', requested, changeRequest: null, confirmedAddress: '1 Đường Thử' },
    ...{ confirmedAt: '2026-12-28T03:00:00.000Z', confirmedByUserId: 1, handoverAt: null, handoverByUserId: null },
    history: [],
  };
  const SHOWROOM = {
    ...{ address: '1 Đường Thử', city: 'Thành phố Hồ Chí Minh', leadHours: 24, openingHours: null, phone: null },
    ...{ name: 'Showroom', directions: null, latitude: null, longitude: null },
  };
  const CHANGE = 'POST /api/v1/orders/21/meeting-change';

  it('asks the shop for a time it can make', async () => {
    const { callsOf } = await show(
      { fulfillmentMethod: 'DIRECT_MEETING', meeting },
      { 'GET /api/v1/shipping/showroom': { body: { showroom: SHOWROOM } }, [CHANGE]: {} },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Đề nghị đổi địa điểm hoặc thời gian' }));
    fireEvent.change(screen.getByLabelText(/^Ngày giao dịch mong muốn/), { target: { value: '2026-12-29' } });
    fireEvent.change(screen.getByLabelText('Khung giờ mong muốn'), { target: { value: '15-18' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề nghị đổi lịch' }));
    await waitFor(() => {
      expect(callsOf(CHANGE)).toEqual([{ date: '2026-12-29', slot: '15-18', note: null }]);
      expect(screen.queryByRole('button', { name: 'Gửi đề nghị đổi lịch' })).not.toBeInTheDocument();
    });
  });
});
