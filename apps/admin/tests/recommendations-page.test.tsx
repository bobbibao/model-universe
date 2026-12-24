import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const COUNTS = { impressions: 1200, clicks: 60, addToCarts: 9, ctrPercent: 5 };
const report = {
  days: 7,
  totals: { ...COUNTS, addToCartPercent: 15, behaviorSignals: 340, sessions: 88 },
  byStrategy: [{ ...COUNTS, strategy: 'bought_together', addToCartPercent: 15 }],
  bySurface: [{ ...COUNTS, surface: 'cart' }],
  topProducts: [
    {
      ...COUNTS,
      ...{ productId: 8, name: 'Zaku', slug: 'zaku', brandName: 'Bandai', scale: '1/100' },
      ...{ listPriceVnd: 900_000, stock: 3 },
    },
  ],
  topSearches: [{ query: 'gundam', count: 12 }],
};
const settings = {
  isEnabled: true,
  weights: { relevance: 50, preference: 20, cooccurrence: 10, popularity: 10, business: 10 },
  maxPerBrandScale: 3,
  preferInStockPreowned: false,
  budgetRatio: 0.7,
  defaultLimit: 8,
  enableFreeshipGapAddons: true,
};

const openPage = () => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    'GET notifications/alerts/live': () => ({ body: { latestId: 0, alerts: [] } }),
    'GET recommendations/report': () => ({ body: report }),
    'GET recommendations/settings': () => ({ body: settings }),
    'PUT recommendations/settings': (body) => ({ body }),
  });
  const saved = () => calls.filter(({ call }) => call === 'PUT recommendations/settings').map(({ body }) => body);
  return { calls, saved, user: userEvent.setup(), ...openAdmin('/recommendations?days=7') };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it('shows what customers did in the days somebody asked for', async () => {
  const { calls } = openPage();
  const table = within(await screen.findByRole('region', { name: 'Theo cách gợi ý' }));
  expect(table.getByRole('row', { name: /Thường mua cùng nhau 1\.200 60 9 5%/ })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Zaku' })).toHaveAttribute('href', '/products/8');
  expect(screen.getByText('gundam')).toHaveTextContent('gundam ×12');
  expect(calls.find(({ call }) => call === 'GET recommendations/report')?.search).toBe('?days=7');
});

it('saves the changed weights and leaves what the page does not show as it was', async () => {
  const { saved, user } = openPage();
  const relevance = await screen.findByRole('textbox', { name: /Độ tương đồng/ });
  await user.clear(relevance);
  await user.type(relevance, '101');
  await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }));
  expect(await screen.findByText('Từ 0 đến 100.')).toBeInTheDocument();
  expect(saved()).toEqual([]);
  await user.clear(relevance);
  await user.type(relevance, '40');
  await user.click(screen.getByRole('checkbox', { name: /Ưu tiên sản phẩm có bản 2hand/ }));
  await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }));
  await waitFor(() => {
    expect(saved()).toEqual([
      { ...settings, preferInStockPreowned: true, weights: { ...settings.weights, relevance: 40 } },
    ]);
  });
});

it('fills in the defaults without saving them', async () => {
  const { saved, user } = openPage();
  await user.click(await screen.findByRole('button', { name: 'Điền lại số mặc định' }));
  expect(screen.getByRole('textbox', { name: /Độ tương đồng/ })).toHaveValue('35');
  expect(screen.getByRole('textbox', { name: /Số sản phẩm hiển thị/ })).toHaveValue('10');
  expect(saved()).toEqual([]);
});
