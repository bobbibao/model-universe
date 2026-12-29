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
  ...{ id: 5, application: 'Claude', returnHost: 'claude.ai', scopes: ['products:read'], allowedBy: 'Lan Trần' },
  ...{ createdAt: '2026-12-20T03:00:00Z', expiresAt: '2027-03-20T03:00:00Z', lastUsedAt: null },
};
const VIEW = {
  ...{ isOn: true, version: 3, isConfigured: true, address: 'https://shop.example/api/mcp/admin' },
  connections: [CONNECTION],
};
const REQUEST = {
  ...{ application: 'Claude Code', returnHost: 'localhost:3118', isOnOwnComputer: true },
  scopes: ['products:read', 'products:write'],
};
const ID = 'abcdefghijklmnopqrstu';
const REQUEST_CALL = `connections/requests/${ID}`;

const open = (path: string, answers: Parameters<typeof stubAdminApi>[0] = {}) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: { ...signedIn('ADMIN'), isOwner: true } }),
    'GET connections': () => ({ body: VIEW }),
    [`GET ${REQUEST_CALL}`]: () => ({ body: REQUEST }),
    'POST step-up': () => ({ status: 204 }),
    [`POST ${REQUEST_CALL}/allow`]: () => ({ body: { continueTo: 'https://shop.example/api/oauth/authorize/x' } }),
    [`POST ${REQUEST_CALL}/refuse`]: () => ({ body: { continueTo: 'https://shop.example/api/oauth/authorize/x' } }),
    'PUT connections/switch': () => ({ status: 204 }),
    'DELETE connections/5': () => ({ status: 204 }),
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
  const table = within(await screen.findByRole('region', { name: 'Các kết nối' }));
  expect(table.getByRole('row', { name: /Claude\s?claude\.ai Chỉ xem Lan Trần Chưa dùng 20\/03\/2027/ })).toBeVisible();
  expect(screen.getByText('https://shop.example/api/mcp/admin')).toBeVisible();

  await user.click(table.getByRole('button', { name: 'Rút quyền của Claude, Lan Trần' }));
  expect(sent()).toEqual([]);
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Rút quyền' }));
  expect(await screen.findByText('Đã rút quyền của Claude.')).toBeInTheDocument();
  expect(sent()).toEqual([['DELETE connections/5', undefined]]);
});

it('lets only the owner turn connections off', async () => {
  const { sent, user } = open('/ai/connections');
  await user.click(await screen.findByRole('switch', { name: /Mở cho ứng dụng kết nối/ }));
  expect(await screen.findByText('Đã đóng mọi kết nối.')).toBeInTheDocument();
  expect(sent()).toEqual([['PUT connections/switch', { isOn: false, expectedVersion: 3 }]]);
});

it('shows another admin their own, and the switch only to look at', async () => {
  open('/ai/connections', { 'GET me': () => ({ body: { ...signedIn('ADMIN'), isOwner: false } }) });
  expect(await screen.findByRole('switch', { name: /Mở cho ứng dụng kết nối/ })).toBeDisabled();
  expect(screen.getByText('Chỉ chủ cửa hàng bật và tắt được.')).toBeVisible();
  expect(screen.getAllByText('Kết nối của bạn')[0]).toBeVisible();
});

it('says what is missing when the server has no key', async () => {
  const body = { ...VIEW, isOn: false, isConfigured: false, connections: [] };
  open('/ai/connections', { 'GET connections': () => ({ body }) });
  expect(await screen.findByRole('switch', { name: /Mở cho ứng dụng kết nối/ })).toBeDisabled();
  expect(screen.getByText(/chưa có khóa CONNECTIONS_KEY/)).toBeVisible();
  expect(screen.queryByText(VIEW.address)).not.toBeInTheDocument();
});

it('names the application and where the answer goes, and allows it with the password', async () => {
  const { sent, user } = openRequest();
  expect(await screen.findByRole('heading', { name: 'Cho Claude Code kết nối với cửa hàng?' })).toBeVisible();
  expect(screen.getByText(/localhost:3118/)).toHaveTextContent('máy tính bạn đang dùng');
  expect(screen.getByText(/khi chính bạn vừa bấm đăng nhập trong Claude Code/)).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Cho phép' }));
  expect(screen.getByText('Nhập mật khẩu của bạn.')).toBeVisible();
  expect(sent()).toEqual([]);

  await user.click(screen.getByRole('checkbox', { name: /Cho sửa sản phẩm/ }));
  await user.type(screen.getByLabelText(/Mật khẩu của bạn/), 'a password');
  await user.click(screen.getByRole('button', { name: 'Cho phép' }));
  await vi.waitFor(() => {
    expect(assign).toHaveBeenCalledWith('https://shop.example/api/oauth/authorize/x');
  });
  expect(sent()).toEqual([
    ['POST step-up', { password: 'a password' }],
    [`POST ${REQUEST_CALL}/allow`, { scopes: ['products:read'] }],
  ]);
});

it('refuses without a password', async () => {
  const { sent, user } = openRequest();
  await user.click(await screen.findByRole('button', { name: 'Từ chối' }));
  await vi.waitFor(() => {
    expect(assign).toHaveBeenCalledOnce();
  });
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
