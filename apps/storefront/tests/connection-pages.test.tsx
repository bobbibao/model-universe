import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import AllowPage from '@/app/[locale]/account/connections/allow/[id]/page';
import ConnectionsPage from '@/app/[locale]/account/connections/page';
import { SessionProvider } from '@/features/session/components/session-provider';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404');
  },
}));
const ID = 'abcdefghijklmnopqrstu';
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/account/connections/allow/abcdefghijklmnopqrstu',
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

const REQUEST_PATH = `/api/v1/connections/requests/${ID}`;
const REQUEST = {
  ...{ application: 'Claude', returnHost: 'claude.ai', isOnOwnComputer: false, account: ACCOUNT.email },
  scopes: ['my-orders:read', 'my-orders:write', 'my-points:read'],
};
const CONNECTION = {
  ...{ id: 5, application: 'Claude', returnHost: 'claude.ai', scopes: ['my-orders:read', 'my-orders:write'] },
  ...{ createdAt: '2026-12-20T03:00:00Z', expiresAt: '2027-03-20T03:00:00Z', lastUsedAt: null },
};
const VIEW = { isOn: true, address: 'https://shop.example/api/mcp/account', connections: [CONNECTION] };
const SIGNED_IN = { 'GET /api/v1/auth/me': { body: { user: ACCOUNT } } };

const assign = vi.fn();
const openAllow = async (answers: Parameters<typeof fakeVisitorApi>[0] = {}) => {
  const { href, origin, pathname, search } = globalThis.location;
  const api = fakeVisitorApi({
    ...SIGNED_IN,
    [`GET ${REQUEST_PATH}`]: { body: REQUEST },
    [`POST ${REQUEST_PATH}/allow`]: { body: { continueTo: 'https://shop.example/api/oauth/authorize/x' } },
    [`POST ${REQUEST_PATH}/refuse`]: { body: { continueTo: 'https://shop.example/api/oauth/authorize/x' } },
    ...answers,
  });
  vi.stubGlobal('location', { href, origin, pathname, search, assign });
  const page = await AllowPage({ params: Promise.resolve({ locale: 'vi', id: ID }) });
  renderPage(<SessionProvider>{page}</SessionProvider>);
  return api;
};
const openList = async (answers: Parameters<typeof fakeVisitorApi>[0] = {}) => {
  const api = fakeVisitorApi({ ...SIGNED_IN, 'GET /api/v1/connections': { body: VIEW }, ...answers });
  const page = await ConnectionsPage({ params: Promise.resolve({ locale: 'vi' }) });
  renderPage(<SessionProvider>{page}</SessionProvider>);
  return api;
};
afterEach(() => {
  vi.unstubAllGlobals();
  assign.mockReset();
});

it('says who asks for which account, and allows what the customer leaves ticked', async () => {
  const api = await openAllow();
  expect(await screen.findByRole('heading', { name: 'Cho Claude kết nối với tài khoản của bạn?' })).toBeVisible();
  expect(screen.getByText(ACCOUNT.email)).toBeVisible();
  expect(screen.getByText('claude.ai')).toBeVisible();

  const orders = within(screen.getByRole('group', { name: /Đơn hàng, thanh toán/ }));
  // To change something needs to see it, and an area nobody asked to change has no box for it.
  fireEvent.click(orders.getByRole('checkbox', { name: 'Xem' }));
  expect(orders.getByRole('checkbox', { name: 'Thay đổi' })).not.toBeChecked();
  fireEvent.click(orders.getByRole('checkbox', { name: 'Thay đổi' }));
  expect(orders.getByRole('checkbox', { name: 'Xem' })).toBeChecked();
  fireEvent.click(orders.getByRole('checkbox', { name: 'Thay đổi' }));
  const points = within(screen.getByRole('group', { name: /Điểm, voucher/ }));
  expect(points.queryByRole('checkbox', { name: 'Thay đổi' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Cho phép' }));
  await waitFor(() => {
    expect(assign).toHaveBeenCalledWith('https://shop.example/api/oauth/authorize/x');
  });
  expect(api.callsOf(`POST ${REQUEST_PATH}/allow`)).toEqual([{ scopes: ['my-orders:read', 'my-points:read'] }]);
});

it('sends the application away', async () => {
  const api = await openAllow();
  fireEvent.click(await screen.findByRole('button', { name: 'Từ chối' }));
  await waitFor(() => {
    expect(assign).toHaveBeenCalledOnce();
  });
  expect(api.callsOf(`POST ${REQUEST_PATH}/refuse`)).toHaveLength(1);
});

it('warns about an application on the computer of the customer', async () => {
  await openAllow({
    [`GET ${REQUEST_PATH}`]: { body: { ...REQUEST, returnHost: 'localhost:3118', isOnOwnComputer: true } },
  });
  expect(await screen.findByText(/khi chính bạn vừa bấm đăng nhập trong Claude/)).toBeVisible();
});

it('says so when the request has ended', async () => {
  await openAllow({ [`GET ${REQUEST_PATH}`]: refusal(404, 'CONNECTION_REQUEST_ENDED') });
  expect(await screen.findByRole('heading', { name: 'Yêu cầu kết nối đã hết hạn' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Cho phép' })).not.toBeInTheDocument();
});

it('asks a guest to sign in and brings them back to the question', async () => {
  await openAllow({ 'GET /api/v1/auth/me': { body: { user: null } } });
  expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
    'href',
    `/auth/signin?redirect=${encodeURIComponent(`/account/connections/allow/${ID}`)}`,
  );
});

it('lists the applications of the customer, and ends one after a question', async () => {
  const api = await openList({ 'DELETE /api/v1/connections/5': { status: 204 } });
  expect(await screen.findByRole('heading', { name: 'Claude' })).toBeVisible();
  expect(screen.getByText(/Xem và thay đổi: Đơn hàng/)).toBeVisible();
  expect(screen.getByText(VIEW.address)).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Ngắt kết nối Claude' }));
  expect(api.callsOf('DELETE /api/v1/connections/5')).toHaveLength(0);
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ngắt kết nối' }));
  expect(await screen.findByText('Đã ngắt kết nối Claude.')).toBeVisible();
  expect(api.callsOf('DELETE /api/v1/connections/5')).toHaveLength(1);
});

it('gives no address while the shop has closed connections', async () => {
  await openList({ 'GET /api/v1/connections': { body: { ...VIEW, isOn: false, connections: [] } } });
  expect(await screen.findByText(/Shop đang tạm đóng kết nối/)).toBeVisible();
  expect(screen.queryByText(VIEW.address)).not.toBeInTheDocument();
});
