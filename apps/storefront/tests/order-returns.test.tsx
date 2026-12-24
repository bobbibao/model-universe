import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '@mu/ui';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderHistoryPage from '@/app/[locale]/order-history/page';
import type { Order } from '@/features/orders/order';
import type { OrderReturns, ReturnCase } from '@/features/returns/return';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { orderOf } from './checkout-fixtures';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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
  ...{ id: 5, orderId: 21, status: 'REQUESTED', customerNote: null, adminNote: null, receivedAt: null },
  ...{ processedAt: null, resolutionVersion: 0, resolutionStatus: null, resolutionTerms: null },
  ...{ createdAt: '2026-12-26T03:00:00.000Z', evidence: [], events: [] },
  lines: [
    {
      ...{ id: 9, orderItemId: 1, productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp' },
      ...{ unitPriceVnd: 500_000, quantity: 1, reason: 'defective', condition: null, refundAmountVnd: null },
      restockedAt: null,
    },
  ],
  ...values,
});
const OFFERED = caseOf({
  ...{ status: 'RECEIVED', resolutionStatus: 'offered', resolutionVersion: 1 },
  resolutionTerms: { outcome: 'partial_refund', details: 'Hoàn một phần vì hộp móp.', refundVnd: 150_000 },
});

const show = async (values: Partial<Order>, answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const api = fakeVisitorApi({
    'GET /api/v1/auth/me': { body: { user: ACCOUNT } },
    'GET /api/v1/orders/21': { body: orderOf(values) },
    'GET /api/v1/orders/21/shipments': { body: [] },
    ...answers,
  });
  const page = await OrderHistoryPage({
    params: Promise.resolve({ locale: 'vi' }),
    searchParams: Promise.resolve({ order: '21' }),
  });
  renderPage(
    <ToastProvider>
      <SessionProvider>{page}</SessionProvider>
    </ToastProvider>,
  );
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
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi yêu cầu đổi trả' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Yêu cầu đổi trả · Đơn MU21' }));
    const send = (): void => {
      fireEvent.click(dialog.getByRole('button', { name: 'Gửi yêu cầu' }));
    };

    send();
    expect(dialog.getByRole('alert')).toHaveTextContent('Hãy chọn ít nhất một mô hình.');
    fireEvent.click(dialog.getByRole('button', { name: 'Thêm một: HG Aerial' }));
    send();
    expect(dialog.getByRole('alert')).toHaveTextContent('Hãy chọn lý do cho từng mô hình đã chọn.');
    fireEvent.change(document.querySelector('select')!, { target: { value: 'defective' } });
    send();
    expect(dialog.getByRole('alert')).toHaveTextContent('Hãy tải lên video mở hộp');

    const input = dialog.getByLabelText(/Video mở hộp và ảnh/);
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] } });
    expect(await dialog.findByRole('alert')).toHaveTextContent('Hãy chọn video MP4');
    fireEvent.change(input, { target: { files: [new File(['x'], 'mo-hang.mp4', { type: 'video/mp4' })] } });
    expect(await dialog.findByText('mo-hang.mp4')).toBeInTheDocument();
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
    expect(await screen.findByText(/150\.000 ₫/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý phương án này' }));
    expect(await screen.findByText(/450\.000 ₫/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Shop vừa thay đổi phương án.');
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý phương án này' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Đồng ý phương án này' })).not.toBeInTheDocument();
    });
    expect(callsOf(DECIDE)).toEqual([
      { decision: 'accepted', expectedVersion: 1 },
      { decision: 'accepted', expectedVersion: 2 },
    ]);
  });

  it('takes no request after 30 days', async () => {
    await show({ status: 'DELIVERED' }, returnsOf({ refusal: 'window_ended' }));
    expect(await screen.findByText(/Đã hết 30 ngày/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi yêu cầu' })).not.toBeInTheDocument();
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
  const CHANGE = 'POST /api/v1/orders/21/meeting-change';

  it('asks the shop for a time it can make', async () => {
    const { callsOf } = await show(
      { fulfillmentMethod: 'DIRECT_MEETING', meeting },
      { 'GET /api/v1/shipping/showroom': { body: { showroom: { leadHours: 24 } } }, [CHANGE]: {} },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Đổi lịch hẹn' }));
    const send = screen.getByRole('button', { name: 'Gửi yêu cầu đổi lịch' });
    await waitFor(() => {
      expect(send).toBeEnabled();
    });
    fireEvent.change(screen.getByLabelText(/Ngày đến showroom/), { target: { value: '2026-12-27' } });
    expect(screen.getByRole('radio', { name: '9h – 12h' })).toBeDisabled();
    fireEvent.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('Hãy chọn ngày và khung giờ');
    fireEvent.click(screen.getByRole('radio', { name: '15h – 18h' }));
    fireEvent.click(send);
    await waitFor(() => {
      expect(callsOf(CHANGE)).toEqual([{ date: '2026-12-27', slot: '15-18', note: null }]);
      expect(callsOf('GET /api/v1/orders/21')).toHaveLength(2);
    });
  });
});
