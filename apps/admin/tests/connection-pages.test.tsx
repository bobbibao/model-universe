import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const assign = vi.fn();
beforeEach(() => {
  const { href, origin, pathname, search } = window.location;
  vi.stubGlobal('location', { href, origin, pathname, search, assign });
});
afterEach(() => {
  vi.unstubAllGlobals();
  assign.mockReset();
});

const CONNECTION = {
  ...{ id: 5, application: 'Claude', returnHost: 'claude.ai', allowedBy: 'Lan Trần' },
  scopes: ['products:read', 'products:write', 'orders:read'],
  blockedScopes: [] as string[],
  ...{ createdAt: '2026-12-20T03:00:00Z', expiresAt: '2027-03-20T03:00:00Z', lastUsedAt: null },
};
const VIEW = {
  ...{ isConfigured: true, address: 'https://shop.example/api/mcp/admin', customerCount: 4 },
  switches: [
    { name: 'admin', isOn: true, version: 3 },
    { name: 'shop', isOn: false, version: 0 },
    { name: 'shop-bridge', isOn: false, version: 0 },
  ],
  connections: [CONNECTION],
};
const REQUEST = {
  ...{ application: 'Claude Code', returnHost: 'localhost:3118', isOnOwnComputer: true },
  scopes: ['products:read', 'products:write', 'orders:read', 'customers:read'],
};
const ID = 'abcdefghijklmnopqrstu';
const REQUEST_CALL = `connections/requests/${ID}`;

const open = (path: string, answers: Parameters<typeof stubAdminApi>[0] = {}) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: { ...signedIn('ADMIN'), isOwner: true } }),
    'GET connections': () => ({ body: VIEW }),
    'GET audit/events': () => ({ body: { items: [], page: 1, perPage: 10, total: 0 } }),
    [`GET ${REQUEST_CALL}`]: () => ({ body: REQUEST }),
    'POST step-up': () => ({ status: 204 }),
    [`POST ${REQUEST_CALL}/allow`]: () => ({ body: { continueTo: 'https://shop.example/api/oauth/authorize/x' } }),
    [`POST ${REQUEST_CALL}/refuse`]: () => ({ body: { continueTo: 'https://shop.example/api/oauth/authorize/x' } }),
    'PUT connections/switch': () => ({ status: 204 }),
    'DELETE connections/5': () => ({ status: 204 }),
    'PUT connections/5/scopes': () => ({ status: 204 }),
    ...answers,
  });
  openAdmin(path);
  // The menu asks the assistant what waits, on every page of this area.
  const isOfPage = (call: string) => !/^(GET|POST agent)/.test(call);
  const sent = () => calls.filter(({ call }) => isOfPage(call)).map(({ call, body }) => [call, body]);
  return { sent, user: userEvent.setup() };
};
const openRequest = (answers?: Parameters<typeof stubAdminApi>[0]) => open(`/ai/connections/allow/${ID}`, answers);

it('shows who is connected, and withdraws one after a question', async () => {
  const { sent, user } = open('/ai/connections');
  const table = within(await screen.findByRole('region', { name: 'Kết nối của quản trị viên' }));
  expect(
    table.getByRole('row', {
      name: /Claude\s?claude\.ai Xem và thay đổi sản phẩm; xem đơn hàng Lan Trần Chưa dùng 20\/03\/2027/,
    }),
  ).toBeVisible();
  expect(screen.getByText('https://shop.example/api/mcp/admin')).toBeVisible();

  await user.click(table.getByRole('button', { name: 'Rút quyền của Claude, Lan Trần' }));
  expect(sent()).toEqual([]);
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Rút quyền' }));
  expect(await screen.findByText('Đã rút quyền của Claude.')).toBeInTheDocument();
  expect(sent()).toEqual([['DELETE connections/5', undefined]]);
});

it('has a switch for admins, one for customers and one for all they can do', async () => {
  const { sent, user } = open('/ai/connections');
  await user.click(await screen.findByRole('switch', { name: /Quản trị viên kết nối/ }));
  expect(await screen.findByText('Đã tắt: Quản trị viên kết nối ứng dụng')).toBeInTheDocument();
  await user.click(await screen.findByRole('switch', { name: /Khách kết nối/ }));
  expect(await screen.findByText('Đã bật: Khách kết nối ứng dụng của họ')).toBeInTheDocument();
  expect(sent()).toEqual([
    ['PUT connections/switch', { name: 'admin', isOn: false, expectedVersion: 3 }],
    ['PUT connections/switch', { name: 'shop', isOn: true, expectedVersion: 0 }],
  ]);
  expect(screen.getByText('Khách đang có 4 ứng dụng kết nối.')).toBeVisible();
});

it('shows another admin their own, and the switches only to look at', async () => {
  const switches = VIEW.switches.map((known) => ({ ...known, isOn: false }));
  open('/ai/connections', {
    'GET me': () => ({ body: { ...signedIn('ADMIN'), isOwner: false } }),
    'GET connections': () => ({ body: { ...VIEW, switches, connections: [] } }),
  });
  for (const known of await screen.findAllByRole('switch')) expect(known).toBeDisabled();
  expect(screen.getByText('Chưa có ứng dụng nào.')).toBeVisible();
  expect(screen.getByText('Chỉ chủ cửa hàng bật và tắt được.')).toBeVisible();
  expect(screen.getAllByText('Kết nối của bạn')[0]).toBeVisible();
});

it('says what is missing when the server has no key', async () => {
  const switches = VIEW.switches.map((known) => ({ ...known, isOn: false }));
  const body = { ...VIEW, switches, isConfigured: false, connections: [] };
  open('/ai/connections', { 'GET connections': () => ({ body }) });
  for (const known of await screen.findAllByRole('switch')) expect(known).toBeDisabled();
  expect(screen.getByText(/chưa cấu hình khóa kết nối ứng dụng/)).toBeVisible();
  expect(screen.getByText('Chưa có ứng dụng nào.')).toBeVisible();
  expect(screen.queryByText(VIEW.address)).not.toBeInTheDocument();
});

const openScopes = (blockedScopes: string[] = [], answers: Parameters<typeof stubAdminApi>[0] = {}) => {
  const body = { ...VIEW, connections: [{ ...CONNECTION, blockedScopes }] };
  const page = open('/ai/connections/5', { 'GET connections': () => ({ body }), ...answers });
  const choose = async (name: string, answer: string) => {
    await page.user.click(await screen.findByRole('combobox', { name }));
    await page.user.click(screen.getByRole('option', { name: answer }));
  };
  return { ...page, choose };
};
const PRODUCTS = 'Sản phẩm, tồn kho, giá bán và giá nhập';
const ORDERS = 'Đơn hàng, giao hàng và trả hàng';

it('leads from the list to what an application may do, and says what is left', async () => {
  const connections = [
    { ...CONNECTION, blockedScopes: ['products:write'] },
    { ...CONNECTION, id: 6, application: 'ChatGPT', blockedScopes: CONNECTION.scopes },
  ];
  const { user } = open('/ai/connections', { 'GET connections': () => ({ body: { ...VIEW, connections } }) });
  const table = within(await screen.findByRole('region', { name: 'Kết nối của quản trị viên' }));
  expect(table.getByRole('row', { name: /Claude.*Xem sản phẩm, đơn hàng Lan Trần/ })).toBeVisible();
  expect(table.getByRole('row', { name: /ChatGPT.*Đang chặn tất cả/ })).toBeVisible();
  await user.click(table.getByRole('link', { name: 'Chỉnh quyền của Claude, Lan Trần' }));
  expect(await screen.findByRole('heading', { name: 'Quyền của Claude' })).toBeVisible();
});

it('blocks one area without a password, and what is changed there along with what is seen', async () => {
  const { sent, choose, user } = openScopes();
  expect(await screen.findByRole('button', { name: 'Lưu' })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: `Chỉ xem: ${ORDERS}` })).toHaveTextContent('Cho phép');
  // Nobody allowed to change orders.
  expect(screen.queryByRole('combobox', { name: `Thay đổi: ${ORDERS}` })).not.toBeInTheDocument();
  expect(screen.getByText(/Chưa cấp lúc kết nối: thay đổi đơn hàng; thu chi;/)).toBeVisible();

  await choose(`Chỉ xem: ${PRODUCTS}`, 'Chặn');
  expect(screen.getByRole('combobox', { name: `Thay đổi: ${PRODUCTS}` })).toHaveTextContent('Chặn');
  expect(screen.getByRole('combobox', { name: 'Chỉ xem: tất cả' })).toHaveTextContent('Từng khu');
  expect(screen.queryByLabelText(/Mật khẩu của bạn/)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Lưu' }));
  expect(await screen.findByText('Đã lưu quyền của Claude.')).toBeInTheDocument();
  expect(sent()).toEqual([
    ['PUT connections/5/scopes', { scopes: ['orders:read'], expectedScopes: CONNECTION.scopes }],
  ]);
});

it('opens something again only with the password', async () => {
  const { sent, choose, user } = openScopes(CONNECTION.scopes);
  await choose('Chỉ xem: tất cả', 'Cho phép');
  expect(screen.getByRole('combobox', { name: `Thay đổi: ${PRODUCTS}` })).toHaveTextContent('Chặn');
  await user.click(screen.getByRole('button', { name: 'Lưu' }));
  expect(screen.getByText('Nhập mật khẩu của bạn.')).toBeVisible();
  expect(sent()).toEqual([]);
  await user.type(screen.getByLabelText(/Mật khẩu của bạn/), 'a password');
  await user.click(screen.getByRole('button', { name: 'Lưu' }));
  expect(await screen.findByText('Đã lưu quyền của Claude.')).toBeInTheDocument();
  expect(sent()).toEqual([
    ['POST step-up', { password: 'a password' }],
    ['PUT connections/5/scopes', { scopes: ['products:read', 'orders:read'], expectedScopes: [] }],
  ]);
});

it('sees an area as soon as it may be changed', async () => {
  const { choose } = openScopes(['products:read', 'products:write']);
  await choose(`Thay đổi: ${PRODUCTS}`, 'Cho phép');
  expect(screen.getByRole('combobox', { name: `Chỉ xem: ${PRODUCTS}` })).toHaveTextContent('Cho phép');
});

it('says so when somebody else changed the rights meanwhile', async () => {
  const { choose, user } = openScopes([], { 'PUT connections/5/scopes': () => refusal(409, 'SETTINGS_CHANGED') });
  await choose(`Chỉ xem: ${ORDERS}`, 'Chặn');
  await user.click(screen.getByRole('button', { name: 'Lưu' }));
  expect(await screen.findByText(/Có người vừa đổi cài đặt này/)).toBeVisible();
});

it('has no rights to show for a connection that ended', async () => {
  open('/ai/connections/77');
  expect(await screen.findByRole('heading', { name: 'Kết nối này đã kết thúc' })).toBeVisible();
});

it('names the application and where the answer goes, and allows it with the password', async () => {
  const { sent, user } = openRequest();
  expect(await screen.findByRole('heading', { name: 'Cho Claude Code kết nối với cửa hàng?' })).toBeVisible();
  expect(screen.getByText(/localhost:3118/)).toHaveTextContent('máy tính bạn đang dùng');
  expect(screen.getByText(/khi chính bạn vừa bấm đăng nhập trong Claude Code/)).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Cho phép' }));
  expect(screen.getByText('Nhập mật khẩu của bạn.')).toBeVisible();
  expect(sent()).toEqual([]);

  const products = within(screen.getByRole('group', { name: 'Sản phẩm, tồn kho, giá bán và giá nhập' }));
  await user.click(products.getByRole('checkbox', { name: 'Thay đổi' }));
  await user.type(screen.getByLabelText(/Mật khẩu của bạn/), 'a password');
  await user.click(screen.getByRole('button', { name: 'Cho phép' }));
  await vi.waitFor(() => {
    expect(assign).toHaveBeenCalledWith('https://shop.example/api/oauth/authorize/x');
  });
  expect(sent()).toEqual([
    ['POST step-up', { password: 'a password' }],
    [`POST ${REQUEST_CALL}/allow`, { scopes: ['products:read', 'orders:read'] }],
  ]);
});

it('gives the personal data of customers only when an admin ticks it', async () => {
  const { sent, user } = openRequest();
  const personal = await screen.findByRole('checkbox', { name: 'Xem dữ liệu cá nhân của khách và đối tác' });
  expect(personal).not.toBeChecked();
  await user.click(personal);
  await user.type(screen.getByLabelText(/Mật khẩu của bạn/), 'a password');
  await user.click(screen.getByRole('button', { name: 'Cho phép' }));
  await vi.waitFor(() => {
    expect(assign).toHaveBeenCalledOnce();
  });
  expect(sent().at(-1)).toEqual([`POST ${REQUEST_CALL}/allow`, { scopes: REQUEST.scopes }]);
});

it('allows nothing at all only as a refusal', async () => {
  const { sent, user } = openRequest();
  await screen.findByRole('group', { name: 'Ứng dụng được làm gì thay bạn' });
  // What is seen goes last, and takes the right to change it along.
  for (const box of screen.getAllByRole('checkbox', { name: 'Xem' })) await user.click(box);
  await user.type(screen.getByLabelText(/Mật khẩu của bạn/), 'a password');
  await user.click(screen.getByRole('button', { name: 'Cho phép' }));
  expect(await screen.findByText('Chọn ít nhất một quyền, hoặc từ chối.')).toBeVisible();
  expect(sent()).toEqual([]);
});

it('refuses without a password and marks only the refuse button busy', async () => {
  const { sent, user } = openRequest();
  const refuseButton = await screen.findByRole('button', { name: 'Từ chối' });
  const allowButton = screen.getByRole('button', { name: 'Cho phép' });
  await user.click(refuseButton);
  await vi.waitFor(() => {
    expect(assign).toHaveBeenCalledOnce();
  });
  expect(refuseButton).toHaveAttribute('aria-busy', 'true');
  expect(allowButton).not.toHaveAttribute('aria-busy');
  expect(sent()).toEqual([[`POST ${REQUEST_CALL}/refuse`, undefined]]);
});

it('allows nothing with a wrong password', async () => {
  const { sent, user } = openRequest({ 'POST step-up': () => refusal(401, 'INVALID_CREDENTIALS') });
  await user.type(await screen.findByLabelText(/Mật khẩu của bạn/), 'wrong');
  await user.click(screen.getByRole('button', { name: 'Cho phép' }));
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(sent()).toHaveLength(1);
  expect(assign).not.toHaveBeenCalled();
});

it('says so when the request has ended', async () => {
  openRequest({ [`GET ${REQUEST_CALL}`]: () => refusal(404, 'CONNECTION_REQUEST_ENDED') });
  expect(await screen.findByRole('heading', { name: 'Yêu cầu kết nối đã hết hạn' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Cho phép' })).not.toBeInTheDocument();
});

it('allows to change an area only together with seeing it', async () => {
  openRequest();
  const products = within(await screen.findByRole('group', { name: 'Sản phẩm, tồn kho, giá bán và giá nhập' }));
  const [read, write] = ['Xem', 'Thay đổi'].map((name) => products.getByRole('checkbox', { name }));
  const user = userEvent.setup();
  await user.click(read!);
  expect(read).not.toBeChecked();
  expect(write).not.toBeChecked();
  await user.click(write!);
  expect(read).toBeChecked();
  expect(write).toBeChecked();
  // An application that asks only to see gets no box for more.
  const orders = within(screen.getByRole('group', { name: 'Đơn hàng, giao hàng và trả hàng' }));
  expect(orders.queryByRole('checkbox', { name: 'Thay đổi' })).not.toBeInTheDocument();
});

const LINE = {
  ...{ id: 9, occurredAt: '2026-12-29T03:00:00Z', actorType: 'user', actorUserId: 7, actorName: 'Lan Trần' },
  ...{ outcome: 'success', reason: null, requestId: null, application: 'Claude' },
};
const WORK = [
  {
    ...{ ...LINE, action: 'adminMcp.run', entityType: 'operation', entityId: 'AdminRefund.sendPayout' },
    details: { changeId: 'x', what: 'Chuyển tiền hoàn cho khách qua payOS', hasCode: true },
  },
  { ...LINE, id: 8, action: 'adminMcp.propose_price', entityType: 'product', entityId: '31', details: {} },
];

it('shows the owner which application did what, and for whom', async () => {
  open('/ai/connections', { 'GET audit/events': () => ({ body: { items: WORK, page: 1, perPage: 10, total: 2 } }) });
  const log = within(await screen.findByRole('region', { name: 'Ứng dụng đã làm gì' }));
  expect(
    log.getByRole('row', {
      name: /Chuyển tiền hoàn cho khách qua payOS\s?Đã xác nhận bằng mã 6 số Claude\s?thay Lan Trần/,
    }),
  ).toBeVisible();
  expect(log.getByRole('link', { name: 'Đề xuất giá' })).toHaveAttribute('href', '/products/31');
});

const CHANGE_CALL = 'connections/changes/0b0f2f7e-6a0a-4c39-9d0c-1f2f3a4b5c6d';
const CHANGE = {
  ...{ application: 'Claude', sentence: 'Chuyển tiền hoàn cho khách qua payOS', isDone: false },
  asked: [{ label: 'Khoản hoàn', value: '12' }],
  now: [{ label: 'Số tiền', value: '1.250.000 ₫' }],
  expiresAt: '2026-12-29T03:10:00Z',
};
const openChange = (answers: Parameters<typeof stubAdminApi>[0] = {}) =>
  open('/ai/connections/confirm/0b0f2f7e-6a0a-4c39-9d0c-1f2f3a4b5c6d', {
    [`GET ${CHANGE_CALL}`]: () => ({ body: CHANGE }),
    [`POST ${CHANGE_CALL}/approve`]: () => ({ status: 204 }),
    [`POST ${CHANGE_CALL}/refuse`]: () => ({ status: 204 }),
    ...answers,
  });

it('shows one change with the numbers of the shop, and does it with the code', async () => {
  const { sent, user } = openChange();
  expect(await screen.findByText('Chuyển tiền hoàn cho khách qua payOS')).toBeVisible();
  expect(screen.getByText('1.250.000 ₫')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Xác nhận' })).toBeDisabled();
  await user.type(screen.getByLabelText(/Mã 6 số/), '123456');
  await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(await screen.findByText(/Đã làm xong: Chuyển tiền hoàn cho khách qua payOS/)).toBeVisible();
  expect(sent()).toEqual([[`POST ${CHANGE_CALL}/approve`, { code: '123456' }]]);
});

it('says why a code did nothing, and takes the next one', async () => {
  const { user } = openChange({ [`POST ${CHANGE_CALL}/approve`]: () => refusal(400, 'WRONG_SECOND_FACTOR') });
  await user.type(await screen.findByLabelText(/Mã 6 số/), '000000');
  await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(await screen.findByText(/Mã không đúng hoặc đã được dùng/)).toBeVisible();
  expect(screen.getByLabelText(/Mã 6 số/)).toHaveValue('');
});

it('does nothing after a no, and says when it is over', async () => {
  const { sent, user } = openChange();
  await user.click(await screen.findByRole('button', { name: 'Từ chối' }));
  expect(await screen.findByText(/Đã từ chối, không có gì thay đổi/)).toBeVisible();
  expect(sent()).toEqual([[`POST ${CHANGE_CALL}/refuse`, undefined]]);
});

it('says so when the change can no longer be confirmed', async () => {
  openChange({ [`GET ${CHANGE_CALL}`]: () => refusal(404, 'CHANGE_ENDED') });
  expect(await screen.findByRole('heading', { name: 'Yêu cầu xác nhận đã hết hạn' })).toBeVisible();
  expect(screen.queryByLabelText(/Mã 6 số/)).not.toBeInTheDocument();
});
