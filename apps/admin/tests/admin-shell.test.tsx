import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { matchRoutes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../src/app/routes';
import { destinationsOf } from '../src/features/shell/utils/navigation';
import { NOBODY, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

afterEach(() => {
  vi.unstubAllGlobals();
});

const menu = () => screen.findByRole('navigation', { name: 'Điều hướng nhân viên' });

describe('the frame of the admin site', () => {
  it('leads to the shop, beside the page somebody works on', async () => {
    stubAdminApi({ 'GET me': () => ({ body: signedIn('STAFF') }) });
    openAdmin('/');
    await menu();
    const [link] = await screen.findAllByRole('link', { name: 'Về cửa hàng' });
    expect(link).toHaveAttribute('href', '/vi/');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('starts staff at the orders, with only their pages in the menu', async () => {
    stubAdminApi({ 'GET me': () => ({ body: signedIn('STAFF') }) });
    const { address } = openAdmin('/');
    const links = within(await menu());
    expect(await links.findByRole('link', { name: 'Đơn hàng' })).toHaveAttribute('aria-current', 'page');
    expect(address()).toBe('/orders');
    expect(links.queryByRole('link', { name: 'Gợi ý thông minh' })).not.toBeInTheDocument();
  });

  it.each(['/finance', '/products/report', '/shipping'])('sends staff from %s to the orders', async (path) => {
    stubAdminApi({ 'GET me': () => ({ body: signedIn('STAFF') }) });
    const { address } = openAdmin(path);
    await menu();
    await waitFor(() => {
      expect(address()).toBe('/orders');
    });
  });

  it('opens a page of the menu for an admin', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET pawn': () => ({ body: [] }),
    });
    const { address } = openAdmin('/');
    const links = within(await menu());
    await userEvent.click(links.getByRole('button', { name: 'Ký gửi, thu mua, cầm cố' }));
    await userEvent.click(links.getByRole('link', { name: 'Lưu giữ cầm cố' }));
    await waitFor(() => {
      expect(document.title).toBe('Lưu giữ cầm cố | Model Universe');
    });
    expect(address()).toBe('/pawn');
  });

  it('has a page behind every entry of the menu', () => {
    for (const { path } of destinationsOf('ADMIN'))
      expect(matchRoutes(routes, path)?.at(-1)?.route.path, path).toBe(path);
  });

  it('opens a page from the quick search', async () => {
    stubAdminApi({ 'GET me': () => ({ body: signedIn('ADMIN') }) });
    const { address } = openAdmin('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Tìm nhanh trang' }));
    await user.keyboard('nha cung cap{Enter}');
    await waitFor(() => {
      expect(address()).toBe('/suppliers');
    });
  });

  it('says when an address is not a page', async () => {
    stubAdminApi({ 'GET me': () => ({ body: signedIn('ADMIN') }) });
    openAdmin('/khong-co');
    expect(await screen.findByText('Không tìm thấy trang')).toBeInTheDocument();
  });

  it('gives the AI an area with a menu of its own, and a way back', async () => {
    stubAdminApi({ 'GET me': () => ({ body: signedIn('ADMIN') }) });
    const { address } = openAdmin('/agent/settings?tab=1');
    await waitFor(() => {
      expect(address()).toBe('/ai/settings?tab=1');
    });
    const back = await screen.findByRole('link', { name: 'Về quản trị cửa hàng' });
    const links = within(await menu());
    expect(links.getByRole('link', { name: 'Cài đặt' })).toHaveAttribute('aria-current', 'page');
    expect(links.queryByRole('link', { name: 'Bảng điều hành' })).not.toBeInTheDocument();
    await userEvent.click(back);
    expect(await screen.findByRole('link', { name: 'Vận hành AI' })).toBeInTheDocument();
    expect(address()).toBe('/dashboard');
    expect(within(await menu()).queryByRole('link', { name: 'Hộp phê duyệt' })).not.toBeInTheDocument();
  });

  it('keeps staff out of the area of the AI', async () => {
    stubAdminApi({ 'GET me': () => ({ body: signedIn('STAFF') }) });
    const { address } = openAdmin('/ai');
    await menu();
    await waitFor(() => {
      expect(address()).toBe('/orders');
    });
    expect(screen.queryByRole('link', { name: 'Vận hành AI' })).not.toBeInTheDocument();
  });

  it('finds a page in the menu by its name, without its signs', async () => {
    stubAdminApi({ 'GET me': () => ({ body: signedIn('ADMIN') }) });
    openAdmin('/');
    const user = userEvent.setup();
    await user.type(await screen.findByRole('searchbox', { name: 'Tìm chức năng…' }), 'ho tro');
    expect(
      within(await menu())
        .getAllByRole('link')
        .map(({ textContent }) => textContent),
    ).toEqual(['Khiếu nại và đổi trả']);
  });

  it('finds the pages of both areas from either, with a slip or as an abbreviation', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'POST agent/server/threads/search': () => ({ body: [] }),
    });
    openAdmin('/audit');
    const user = userEvent.setup();
    const box = await screen.findByRole('searchbox', { name: 'Tìm chức năng…' });
    const found = async (wanted: string) => {
      await user.clear(box);
      await user.type(box, wanted);
      return within(await menu())
        .queryAllByRole('link')
        .map((link) => link.getAttribute('href'));
    };
    expect(await found('dh')).toContain('/orders');
    expect(await found('hop phe duyet')).toEqual(['/ai/inbox']);
    expect(await found('dơn hagn')).toContain('/orders');
    expect(await found('freeship')).toEqual(['/free-shipping']);
    expect(await found('xyzqw')).toEqual([]);
  });

  it('finds the pages of the shop from the area of the AI', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'POST agent/server/threads/search': () => ({ body: [] }),
    });
    openAdmin('/ai/inbox');
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Tìm chức năng…' }), 'qtk');
    const links = within(await menu()).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toContain('/gifts');
  });

  it('folds the list somebody comes from, and keeps the whole menu short', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET pawn': () => ({ body: [] }),
      'GET categories': () => ({ body: [] }),
    });
    openAdmin('/categories');
    const links = within(await menu());
    const from = await links.findByRole('button', { name: 'Mô hình và kho' });
    await waitFor(() => {
      expect(from).toHaveAttribute('aria-expanded', 'true');
    });
    await userEvent.click(links.getByRole('button', { name: 'Ký gửi, thu mua, cầm cố' }));
    await userEvent.click(links.getByRole('link', { name: 'Lưu giữ cầm cố' }));
    await waitFor(() => {
      expect(from).toHaveAttribute('aria-expanded', 'false');
    });
    expect(links.getAllByRole('button')).toHaveLength(9);
  });

  it('keeps the menu as narrow as somebody left it', async () => {
    window.localStorage.clear();
    stubAdminApi({ 'GET me': () => ({ body: signedIn('ADMIN') }) });
    openAdmin('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Thu gọn menu' }));
    expect(screen.queryByRole('searchbox', { name: 'Tìm chức năng…' })).not.toBeInTheDocument();
    cleanup();

    openAdmin('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Mở rộng menu' }));
    expect(screen.getByRole('searchbox', { name: 'Tìm chức năng…' })).toBeInTheDocument();
    window.localStorage.clear();
  });

  it('signs out', async () => {
    let isSignedIn = true;
    stubAdminApi({
      'GET me': () => ({ body: isSignedIn ? signedIn('ADMIN', true) : NOBODY }),
      'POST logout': () => {
        isSignedIn = false;
        return { status: 204 };
      },
    });
    const { address } = openAdmin('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Tài khoản của bạn/ }));
    expect(within(await screen.findByRole('menu')).getByText('Quản trị viên chính')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }));
    expect(await screen.findByRole('heading', { name: 'Đăng nhập quản trị' })).toBeInTheDocument();
    expect(address()).toBe('/login');
  });

  it('defaults to light mode even when the system prefers dark, and keeps a user choice', async () => {
    window.localStorage.clear();
    document.body.classList.remove('dark');
    document.documentElement.classList.remove('dark');
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)',
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));
    stubAdminApi({ 'GET me': () => ({ body: signedIn('ADMIN') }) });
    openAdmin('/');
    const toggle = await screen.findByRole('button', { name: 'Dùng giao diện tối' });
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(document.body.classList.contains('dark')).toBe(false);
    });

    await userEvent.click(toggle);
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.body.classList.contains('dark')).toBe(true);
      expect(window.localStorage.getItem('color-theme')).toBe('"dark"');
    });
    cleanup();

    openAdmin('/');
    expect(await screen.findByRole('button', { name: 'Dùng giao diện sáng' })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.body.classList.contains('dark')).toBe(true);
    });
    window.localStorage.clear();
  });

  it('offers another try when the server does not answer', async () => {
    stubAdminApi({});
    openAdmin('/');
    expect(await screen.findByText(/Không kết nối được với máy chủ/)).toBeInTheDocument();
    stubAdminApi({ 'GET me': () => ({ body: signedIn('ADMIN') }) });
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await menu()).toBeInTheDocument();
  });
});
