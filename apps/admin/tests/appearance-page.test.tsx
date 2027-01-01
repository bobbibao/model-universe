import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAppearance } from '../src/features/appearance/utils/appearance';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const page = document.documentElement;

beforeEach(() => {
  window.localStorage.clear();
  applyAppearance();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  applyAppearance();
});

const open = async (role: 'ADMIN' | 'STAFF' = 'ADMIN') => {
  stubAdminApi({ 'GET me': () => ({ body: signedIn(role) }) });
  const opened = openAdmin('/appearance');
  await screen.findByRole('group', { name: 'Bảng màu' });
  return opened;
};

describe('the appearance page', () => {
  it('opens for staff too, from the foot of the menu', async () => {
    const { address } = await open('STAFF');
    expect(address()).toBe('/appearance');
    expect(screen.getByRole('link', { name: 'Giao diện' })).toHaveAttribute('aria-current', 'page');
  });

  it('puts each choice on the page at once, and keeps it in this browser', async () => {
    await open();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Tối' }));
    await user.click(screen.getByRole('button', { name: 'Xanh rêu' }));
    await user.click(screen.getByRole('button', { name: 'Lớn' }));
    await user.click(screen.getByRole('button', { name: 'Gọn' }));
    await user.click(screen.getByRole('button', { name: 'Nhẹ' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Độ bo góc' }), { target: { value: '50' } });
    expect(page).toHaveClass('dark');
    expect(page.dataset).toMatchObject({ palette: 'moss', text: 'large', density: 'compact', motion: 'calm' });
    expect(page.style.getPropertyValue('--round')).toBe('0.5');
    expect(window.localStorage.getItem('color-theme')).toBe('"dark"');
    expect(JSON.parse(window.localStorage.getItem('admin-appearance') ?? '')).toMatchObject({
      palette: 'moss',
      roundness: 50,
    });
    // The button above the page tells the same.
    expect(screen.getByRole('button', { name: 'Dùng giao diện sáng' })).toBeInTheDocument();
  });

  it('goes back to how it was designed, without a mark left', async () => {
    window.localStorage.setItem('admin-appearance', JSON.stringify({ palette: 'clay', roundness: 0 }));
    await open();
    expect(page.dataset.palette).toBe('clay');
    const reset = screen.getByRole('button', { name: 'Về mặc định' });
    await userEvent.click(reset);
    await waitFor(() => {
      expect(reset).toBeDisabled();
    });
    expect(page.dataset).not.toHaveProperty('palette');
    expect(page.style.getPropertyValue('--round')).toBe('');
  });

  it('follows the computer when somebody asks for that', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    await open();
    expect(page).not.toHaveClass('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Theo máy' }));
    expect(page).toHaveClass('dark');
  });

  it('takes what a browser kept only where it holds', () => {
    window.localStorage.setItem('color-theme', '"purple"');
    window.localStorage.setItem(
      'admin-appearance',
      JSON.stringify({ palette: 'neon', roundness: 900, motion: 'calm' }),
    );
    applyAppearance();
    expect(page).not.toHaveClass('dark');
    expect(page.dataset).not.toHaveProperty('palette');
    expect(page.style.getPropertyValue('--round')).toBe('');
    expect(page.dataset.motion).toBe('calm');
  });
});
