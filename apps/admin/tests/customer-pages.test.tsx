import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T02:00:00.000Z';
const pageOf = (...items: readonly unknown[]) => ({ items, page: 1, perPage: 20, total: items.length });

const openPage = (path: string, answers: Answers, role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn(role) }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  const searches = (call: string) => calls.filter((made) => made.call === call).map(({ search }) => search);
  return { sent, searches, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const account = {
  id: 3,
  email: 'an@test.example',
  firstName: 'An',
  lastName: 'Nguyễn',
  phone: '0901234567',
  address: '12 Lê Lợi',
  gender: null,
  birthDate: null,
  avatar: null,
  role: 'USER',
  commerceScopes: [],
  isActive: true,
  createdAt: AT,
  updatedAt: AT,
  completedOrders: 2,
  lastDeliveredAt: AT,
};
const myself = { ...account, id: 7, firstName: 'Lan', lastName: 'Trần', role: 'ADMIN' };
const LIST: Answers = {
  'GET users': () => ({ body: pageOf(account, myself) }),
  'GET users/stats': () => ({ body: { total: 40, new30Days: 5, purchased: 12, repeat: 4 } }),
};

it('lists customers first, and a figure narrows the list to those it counts', async () => {
  const { searches, address, user } = openPage('/customers', LIST);
  const customerLink = await screen.findByRole('link', { name: 'Nguyễn An' });
  expect(customerLink).toHaveAttribute('href', '/customers/3');
  expect(customerLink.parentElement).toHaveClass('relative', 'max-sm:min-h-11');
  expect(customerLink).toHaveClass('after:absolute', 'after:inset-0');
  expect(customerLink.parentElement).not.toHaveClass('min-h-11');
  expect(searches('GET users')[0]).toContain('role=USER');
  await user.click(screen.getByRole('link', { name: /Khách quay lại/ }));
  expect(await screen.findByRole('link', { name: /Khách quay lại/, current: true })).toBeInTheDocument();
  expect(address()).toBe('/customers?segment=repeat');
  expect(searches('GET users').at(-1)).toContain('segment=repeat');
});

it('locks an account only after a confirmation, and offers nothing for the own one', async () => {
  const { sent, user } = openPage('/customers', {
    ...LIST,
    'PUT users/3/status': () => ({ body: { ...account, isActive: false } }),
  });
  await user.click(await screen.findByRole('button', { name: 'Khóa Nguyễn An' }));
  expect(sent('PUT users/3/status')).toEqual([]);
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Khóa tài khoản' }));
  expect(await screen.findByText('Đã cập nhật tài khoản Nguyễn An.')).toBeInTheDocument();
  expect(sent('PUT users/3/status')).toEqual([{ isActive: false }]);

  expect(screen.queryByRole('button', { name: 'Khóa Trần Lan' })).not.toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Vai trò của Trần Lan' })).toBeDisabled();
});

it('changes a role only after a confirmation, and says why the server refuses', async () => {
  const { sent, user } = openPage('/customers', {
    ...LIST,
    'PUT users/3/role': () => ({ status: 400, body: { code: 'invalid_request', message: '-', reason: 'OWN_ACCOUNT' } }),
  });
  await screen.findByRole('link', { name: 'Nguyễn An' });
  await user.click(screen.getByRole('combobox', { name: 'Vai trò của Nguyễn An' }));
  await user.click(await screen.findByRole('option', { name: 'Nhân viên' }));
  expect(sent('PUT users/3/role')).toEqual([]);
  const roleDialog = screen.getByRole('alertdialog');
  expect(roleDialog).toHaveTextContent('Quyền Tài chính và Pháp chế đã cấp cũng bị gỡ.');
  await user.click(within(roleDialog).getByRole('button', { name: 'Đổi vai trò' }));
  await vi.waitFor(() => {
    expect(sent('PUT users/3/role')).toEqual([{ role: 'STAFF' }]);
  });
  expect(await screen.findByText(/của chính mình/)).toBeInTheDocument();
});

const seen = { uses: 3, lastAt: AT };
const entry = { id: 1, kind: 'earn', balanceDelta: 90, lifetimeDelta: 90, reason: 'MU12', createdAt: AT };
const profile = {
  account: { ...account, isGoogleLinked: true },
  stats: {
    orders: 60,
    delivered: 2,
    open: 1,
    cancelled: 1,
    spentVnd: 1_900_000,
    averageOrderVnd: 950_000,
    discountVnd: 0,
    lastDeliveredAt: AT,
    returns: 1,
    wishlist: 2,
  },
  orders: [
    {
      id: 12,
      status: 'DELIVERED',
      totalVnd: 900_000,
      couponCode: 'TET',
      createdAt: AT,
      items: [{ productName: 'Zaku', quantity: 2 }],
    },
  ],
  topProducts: [{ productId: 8, name: 'Zaku', quantity: 2 }],
  phones: [{ ...seen, value: '0901234567', sources: ['order', 'hold'], names: ['Nguyễn An'] }],
  addresses: [{ ...seen, value: '12 Lê Lợi, TP.HCM', sources: ['address_book'] }],
  loyalty: {
    available: 1_090,
    lifetime: 1_200,
    tier: { name: 'SILVER', points: 1_000 },
    nextTier: { name: 'GOLD', points: 3_000 },
    history: [
      { ...entry, details: { orderId: 12, eligibleVnd: 900_000 } },
      { ...entry, id: 2, kind: 'adjust', balanceDelta: -10, lifetimeDelta: 0, reason: 'Nhập nhầm', details: {} },
    ],
  },
  vouchers: [
    {
      code: 'QUA-1',
      title: 'Quà sinh nhật',
      benefitType: 'product',
      discountPercent: 0,
      fixedAmountVnd: 50_000,
      expiresAt: AT,
    },
  ],
  holds: [{ id: 5, productName: 'Nu', status: 'holding', totalVnd: 500_000, paidVnd: 100_000, createdAt: AT }],
  returns: [{ id: 6, orderId: 12, status: 'REQUESTED', createdAt: AT }],
  messages: [{ id: 9, message: 'Shop còn hàng không?', status: 'NEW', createdAt: AT }],
};

it('shows what the shop knows about one customer', async () => {
  openPage('/customers/3', { 'GET users/3/profile': () => ({ body: profile }) });
  expect(await screen.findByRole('heading', { name: /Nguyễn An/ })).toBeInTheDocument();
  expect(screen.getByText(/còn 1\.800 điểm lên Vàng/)).toBeInTheDocument();
  expect(screen.getByText('Hiển thị 1 đơn gần nhất.')).toBeInTheDocument();
  expect(screen.getByText(/Đơn hàng, Giữ hàng · dùng 3 lần/)).toBeInTheDocument();
  expect(screen.getByText('+90')).toBeInTheDocument();
  expect(screen.getByText('Nhập nhầm')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Yêu cầu #6 cho MU12' })).toHaveAttribute('href', '/returns/6');
  for (const link of screen.getAllByRole('link', { name: 'MU12' })) expect(link).toHaveAttribute('href', '/orders/12');
});

it('keeps customers from staff, who still answer the messages', async () => {
  const message = {
    id: 9,
    name: 'An',
    email: 'an@test.example',
    phone: '0901234567',
    company: null,
    message: 'Shop còn hàng không?',
    status: 'NEW',
    createdAt: AT,
  };
  const { sent, user } = openPage(
    '/contacts',
    {
      'GET contacts': () => ({ body: pageOf(message) }),
      'PUT contacts/9/status': () => ({ body: { ...message, status: 'HANDLED' } }),
    },
    'STAFF',
  );
  const senderButton = await screen.findByRole('button', { name: 'An' });
  expect(senderButton.parentElement).toHaveClass('relative', 'max-sm:min-h-11');
  expect(senderButton).toHaveClass('after:absolute', 'after:inset-0');
  expect(senderButton.parentElement).not.toHaveClass('min-h-11');
  await user.click(senderButton);
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByRole('link', { name: message.email })).toHaveClass('max-sm:min-h-11');
  expect(dialog.getByRole('link', { name: message.phone })).toHaveClass('max-sm:min-h-11');
  expect(screen.getByText('1 tin mới')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Khách hàng' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Đánh dấu đã xử lý' }));
  expect(await screen.findByText('Đã đánh dấu là đã xử lý.')).toBeInTheDocument();
  expect(sent('PUT contacts/9/status')).toEqual([{ status: 'HANDLED' }]);
});

const colleague = { ...profile, account: { ...profile.account, id: 9, role: 'ADMIN' } };
const COLLEAGUE: Answers = {
  'GET users/9/profile': () => ({ body: colleague }),
  'GET commerce/access': () => ({
    body: { canAssign: true, ...pageOf({ ...account, id: 9, role: 'ADMIN', commerceScopes: ['finance'] }) },
  }),
};

it('lets the owner choose what an admin decides about money, with a reason', async () => {
  const { sent, user } = openPage('/customers/9', {
    ...COLLEAGUE,
    'GET me': () => ({ body: signedIn('ADMIN', true) }),
    'POST commerce/access/9': () => ({ body: { user: account } }),
  });
  const finance = await screen.findByRole('checkbox', { name: /Tài chính/ });
  expect(finance).toBeChecked();
  await user.click(finance);
  await user.click(screen.getByRole('checkbox', { name: /Pháp chế/ }));
  await user.click(screen.getByRole('button', { name: 'Lưu quyền' }));
  expect(sent('POST commerce/access/9')).toEqual([]);
  await user.type(screen.getByRole('textbox', { name: /Lý do/ }), 'Đổi việc');
  await user.click(screen.getByRole('button', { name: 'Lưu quyền' }));
  expect(await screen.findByText('Đã lưu quyền.')).toBeInTheDocument();
  expect(sent('POST commerce/access/9')).toEqual([{ scopes: ['compliance'], reason: 'Đổi việc' }]);
});

it('lets the owner choose where a member of staff works, at least somewhere', async () => {
  const { sent, user } = openPage('/customers/9', {
    ...COLLEAGUE,
    'GET users/9/profile': () => ({ body: { ...colleague, account: { ...colleague.account, role: 'STAFF' } } }),
    'GET commerce/access': () => ({ body: { canAssign: true, ...pageOf({ ...account, id: 9, role: 'STAFF' }) } }),
    'GET me': () => ({ body: signedIn('ADMIN', true) }),
    'POST commerce/access/9': () => ({ body: { user: account } }),
  });
  const shop = await screen.findByRole('checkbox', { name: /Bán hàng/ });
  expect(shop).toBeChecked();
  await user.click(shop);
  await user.type(screen.getByRole('textbox', { name: /Lý do/ }), 'Chuyển sang theo dõi AI');
  await user.click(screen.getByRole('button', { name: 'Lưu quyền' }));
  expect(screen.getByText('Chọn ít nhất một khu vực.')).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: /Vận hành AI/ }));
  await user.click(screen.getByRole('button', { name: 'Lưu quyền' }));
  expect(await screen.findByText('Đã lưu quyền.')).toBeInTheDocument();
  expect(sent('POST commerce/access/9')).toEqual([{ scopes: ['ai'], reason: 'Chuyển sang theo dõi AI' }]);
});

it('resets a lost authenticator app only after the password of the owner', async () => {
  let isRight = false;
  const { sent, user } = openPage('/customers/9', {
    ...COLLEAGUE,
    'GET me': () => ({ body: signedIn('ADMIN', true) }),
    'POST step-up': () =>
      isRight ? { status: 204 } : { status: 401, body: { code: 'unauthorized', message: '-', reason: 'PASSWORD' } },
    'DELETE users/9/second-factor': () => ({ status: 204 }),
  });
  const password = await screen.findByLabelText(/Mật khẩu của bạn/);
  const reset = screen.getByRole('button', { name: 'Đặt lại ứng dụng xác thực' });
  await user.click(reset);
  expect(sent('POST step-up')).toEqual([]);
  await user.type(password, 'sai');
  await user.click(reset);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(sent('DELETE users/9/second-factor')).toEqual([]);
  isRight = true;
  await user.type(password, 'đúng');
  await user.click(reset);
  expect(await screen.findByText(/Đã đặt lại/)).toBeInTheDocument();
  expect(sent('DELETE users/9/second-factor')).toHaveLength(1);
});

it('shows the permissions of a colleague to nobody but the owner', async () => {
  const { searches } = openPage('/customers/9', COLLEAGUE);
  await screen.findByRole('heading', { name: /Nguyễn An/ });
  expect(screen.queryByText('Quyền và xác thực')).not.toBeInTheDocument();
  expect(searches('GET commerce/access')).toEqual([]);
});

it('clears the search box when a segment link resets the URL search', async () => {
  const { address, user } = openPage('/customers?q=an', LIST);
  const search = await screen.findByPlaceholderText('Tìm tên, email, số điện thoại…');
  expect(search).toHaveValue('an');
  await user.click(screen.getByRole('link', { name: /Khách quay lại/ }));
  expect(await screen.findByRole('link', { name: /Khách quay lại/, current: true })).toBeInTheDocument();
  expect(address()).toBe('/customers?segment=repeat');
  expect(search).toHaveValue('');
});

it('lets the owner retry loading permissions after a temporary error', async () => {
  let attempts = 0;
  const { user } = openPage('/customers/9', {
    ...COLLEAGUE,
    'GET me': () => ({ body: signedIn('ADMIN', true) }),
    'GET commerce/access': () => {
      attempts += 1;
      if (attempts === 1) return { status: 500, body: { code: 'internal', message: '-' } };
      return {
        body: { canAssign: true, ...pageOf({ ...account, id: 9, role: 'ADMIN', commerceScopes: ['finance'] }) },
      };
    },
  });
  expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa thực hiện được/);
  await user.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByRole('checkbox', { name: /Tài chính/ })).toBeChecked();
});

it('keeps the contact message modal open while updating status so errors are not swallowed', async () => {
  const message = {
    id: 9,
    name: 'An',
    email: 'an@test.example',
    phone: null,
    company: null,
    message: 'Shop còn hàng không?',
    status: 'NEW',
    createdAt: AT,
  };
  let finish: (() => void) | undefined;
  const { user } = openPage('/contacts', { 'GET contacts': () => ({ body: pageOf(message) }) }, 'STAFF');
  const stubbedFetch = globalThis.fetch;
  vi.stubGlobal('fetch', (input: Request | string, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.url;
    const method = typeof input === 'string' ? (init?.method ?? 'GET') : input.method;
    if (method === 'PUT' && url.includes('/contacts/9/status')) {
      return new Promise<Response>((resolve) => {
        finish = () => {
          resolve(
            new Response(JSON.stringify({ code: 'internal', message: '-' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        };
      });
    }
    return stubbedFetch(input, init);
  });
  const senderButton = await screen.findByRole('button', { name: 'An' });
  expect(senderButton.parentElement).toHaveClass('relative', 'max-sm:min-h-11');
  expect(senderButton).toHaveClass('after:absolute', 'after:inset-0');
  expect(senderButton.parentElement).not.toHaveClass('min-h-11');
  await user.click(senderButton);
  const dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Đánh dấu đã xử lý' }));
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  finish?.();
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(/Chưa thực hiện được/);
});
