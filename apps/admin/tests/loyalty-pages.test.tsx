import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T02:00:00.000Z';

const openPage = (path: string, answers: Answers) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  return { sent, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const claim = {
  id: 4,
  userId: 3,
  status: 'submitted',
  transactionReference: 'HD-2024-001',
  transactionDate: AT,
  claimedVnd: 800_000,
  note: 'Mua tại cửa hàng',
  recognizedVnd: null,
  verifiedReference: null,
  reviewReason: null,
  reviewedByUserId: null,
  reviewedAt: null,
  createdAt: AT,
};
const gift = {
  id: 6,
  userId: 3,
  pointsCost: 500,
  rewardSnapshot: { name: 'Zaku' },
  status: 'requested',
  shipping: {
    recipientName: 'Nguyễn An',
    phone: '0901234567',
    address: '12 Lê Lợi',
    ward: null,
    district: null,
    city: 'TP.HCM',
    note: null,
  },
};
const queue = {
  holds: { returnControlDays: 7, orders: [{ orderId: 12, userId: 5, points: 25, creditsAt: AT }] },
  recordedPurchases: [],
  recordedOrders: [],
  repeatedEvidence: [],
  claims: [claim],
  gifts: [gift, { ...gift, id: 7, status: 'issued', shipping: null }],
  customers: { 3: { id: 3, name: 'Nguyễn An', email: 'an@test.example', phone: null } },
};

it('shows what members wait for and records a gift that left', async () => {
  let isSent = false;
  const { sent, user } = openPage('/loyalty', {
    'GET loyalty': () => ({ body: isSent ? { ...queue, gifts: [] } : queue }),
    'POST loyalty/gifts/6/fulfill': () => {
      isSent = true;
      return { body: { ...gift, status: 'fulfilled' } };
    },
  });
  expect(await screen.findByRole('link', { name: '#4 · HD-2024-001' })).toHaveAttribute('href', '/loyalty/claims/4');
  expect(screen.getByText(/Tài khoản #5/)).toHaveTextContent('MU12');
  expect(screen.getByText('Nguyễn An · 0901234567 · 12 Lê Lợi, TP.HCM')).toBeInTheDocument();
  expect(screen.getByText('Chờ khách gửi địa chỉ nhận quà.')).toBeInTheDocument();

  await user.type(screen.getByRole('textbox', { name: /Mã bàn giao/ }), 'VD123');
  await user.click(screen.getByRole('button', { name: 'Ghi nhận giao quà' }));
  expect(sent('POST loyalty/gifts/6/fulfill')).toEqual([]);
  await user.click(screen.getByRole('checkbox', { name: /Tôi đã bàn giao/ }));
  await user.click(screen.getByRole('button', { name: 'Ghi nhận giao quà' }));
  expect(await screen.findByText('Không có quà chờ giao.')).toBeInTheDocument();
  expect(sent('POST loyalty/gifts/6/fulfill')).toEqual([{ fulfillmentReference: 'VD123', handoverVerified: true }]);
});

it('takes points away under one request key until the answer arrives', async () => {
  let attempts = 0;
  const { sent, user } = openPage('/loyalty', {
    'GET loyalty': () => ({ body: queue }),
    'GET direct-sales/customers': () => ({
      body: [{ id: 3, name: 'Nguyễn An', email: 'an@test.example', phone: null }],
    }),
    'POST loyalty/adjustments': () =>
      ++attempts === 1 ? { status: 500, body: { code: 'internal', message: '-' } } : { body: { id: 1 } },
  });
  await user.type(await screen.findByRole('searchbox', { name: /khách/i }), 'an@');
  await user.click(await screen.findByRole('button', { name: /Nguyễn An/ }));
  await user.click(screen.getByRole('combobox', { name: 'Thay đổi' }));
  await user.click(await screen.findByRole('option', { name: 'Trừ điểm' }));
  await user.type(screen.getByRole('textbox', { name: /Số điểm/ }), '40');
  const submit = screen.getByRole('button', { name: 'Điều chỉnh điểm' });
  await user.click(submit);
  expect(sent('POST loyalty/adjustments')).toEqual([]);
  await user.type(screen.getByRole('textbox', { name: /Lý do/ }), 'Cộng nhầm');
  await user.click(submit);
  await screen.findByText(/Chưa thực hiện được/);
  await user.click(submit);
  expect(await screen.findByText('Đã điều chỉnh điểm của Nguyễn An.')).toBeInTheDocument();
  const [first, second] = sent('POST loyalty/adjustments');
  expect(first).toMatchObject({ userId: 3, pointsDelta: -40, reason: 'Cộng nhầm' });
  expect(second).toEqual(first);
});

it('offers a product for points under both names', async () => {
  const product = { id: 8, name: 'Zaku', sku: 'ZK-1', stock: 3, isArchived: false };
  const { sent, user } = openPage('/loyalty', {
    'GET loyalty': () => ({ body: queue }),
    'GET products': () => ({ body: { items: [product], page: 1, perPage: 10, total: 1 } }),
    'POST loyalty/gifts': () => ({ status: 201, body: { id: 1 } }),
  });
  await user.click(await screen.findByRole('tab', { name: 'Thêm quà đổi điểm' }));
  await user.type(await screen.findByRole('searchbox', { name: 'Sản phẩm làm quà' }), 'zaku');
  await user.click(await screen.findByRole('button', { name: /ZK-1/ }));
  await user.type(screen.getByRole('textbox', { name: /Điểm cần đổi/ }), '300');
  await user.click(screen.getByRole('button', { name: 'Thêm quà' }));
  await waitFor(() => {
    expect(sent('POST loyalty/gifts')).toEqual([{ productId: 8, pointsCost: 300, titleVi: 'Zaku', titleEn: 'Zaku' }]);
  });
});

it('gives points for an old purchase only once somebody verified it, and refuses with a reason alone', async () => {
  const detail = {
    ...claim,
    evidence: [{ id: 21, originalName: 'hoa-don.jpg', mimeType: 'image/jpeg', sizeBytes: 9, createdAt: AT }],
    customer: queue.customers[3],
  };
  const { sent, user } = openPage('/loyalty/claims/4', {
    'GET loyalty': () => ({
      body: {
        ...queue,
        recordedPurchases: [
          { claimId: 4, orderId: 891 },
          { claimId: 9, orderId: 892 },
        ],
      },
    }),
    'GET loyalty/claims/4': () => ({ body: detail }),
    'POST loyalty/claims/4/review': () => ({
      status: 409,
      body: { code: 'conflict', message: '-', reason: 'PURCHASE_REWARDED' },
    }),
  });
  expect(await screen.findByRole('link', { name: 'hoa-don.jpg' })).toHaveAttribute('href', '/api/v1/files/21');
  expect(screen.getByRole('link', { name: 'MU891' })).toHaveAttribute('href', '/orders?q=MU891');
  expect(screen.queryByRole('link', { name: 'MU892' })).toBeNull();
  const form = within(screen.getByRole('complementary', { name: 'Quyết định' }));
  await user.type(form.getByRole('textbox', { name: /Lý do/ }), 'Đúng hóa đơn');
  await user.click(form.getByRole('button', { name: 'Duyệt và cộng điểm' }));
  expect(sent('POST loyalty/claims/4/review')).toEqual([]);
  await user.type(form.getByRole('textbox', { name: /Mã giao dịch đã đối chiếu/ }), 'HD-2024-001');
  await user.click(form.getByRole('checkbox', { name: /Tôi đã xác minh/ }));
  await user.click(form.getByRole('button', { name: 'Duyệt và cộng điểm' }));
  expect(await screen.findByText('Mã giao dịch này đã được cộng điểm rồi.')).toBeInTheDocument();

  await user.click(form.getByRole('combobox', { name: 'Quyết định' }));
  await user.click(await screen.findByRole('option', { name: 'Từ chối' }));
  await user.click(form.getByRole('button', { name: 'Từ chối giao dịch' }));
  await waitFor(() => {
    expect(sent('POST loyalty/claims/4/review')).toEqual([
      {
        decision: 'approved',
        reason: 'Đúng hóa đơn',
        recognizedVnd: 800_000,
        verifiedReference: 'HD-2024-001',
        transactionVerified: true,
      },
      { decision: 'rejected', reason: 'Đúng hóa đơn' },
    ]);
  });
});

it('flags repeated evidence and searches past claims by product', async () => {
  const { user } = openPage('/loyalty', {
    'GET loyalty': () => ({
      body: {
        ...queue,
        repeatedEvidence: [[4, 8]],
        claims: [
          claim,
          {
            ...claim,
            id: 8,
            transactionReference: 'other-invoice',
            productName: 'Sample model',
            status: 'approved',
            awardedPoints: 45,
          },
        ],
      },
    }),
  });
  expect(await screen.findAllByText(/Kiểm tra trùng mã hoặc bằng chứng/)).toHaveLength(2);
  await user.type(screen.getByRole('textbox', { name: 'Tìm yêu cầu' }), 'sample');
  expect(screen.queryByText(/HD-2024-001/)).toBeNull();
  expect(screen.getByRole('link', { name: /Sample model/ })).toHaveAttribute('href', '/loyalty/claims/8');
});

it('flags matching bank and payOS references on pending claims', async () => {
  openPage('/loyalty', {
    'GET loyalty': () => ({
      body: {
        ...queue,
        claims: [
          { ...claim, transferCode: 'FT12345678' },
          { ...claim, id: 8, transactionReference: 'other-invoice', transferCode: 'PAYOS-FT12345678' },
        ],
      },
    }),
  });
  expect(await screen.findAllByText(/Kiểm tra trùng mã hoặc bằng chứng/)).toHaveLength(2);
});
