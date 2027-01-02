import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFinanceQuery } from '../src/features/finance/utils/finance-query';
import { product } from './catalog-fixtures';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

afterEach(() => {
  vi.unstubAllGlobals();
});

const productAnswers = (scopes: readonly string[]) => ({
  'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes } }),
  'GET products/5': () => ({ body: product() }),
  'GET categories': () => ({ body: [] }),
  'GET condition-nodes': () => ({ body: [] }),
  'GET suppliers/options': () => ({ body: [] }),
  'GET products/5/stock-adjustments': () => ({ body: [] }),
});

describe('admin parity with today site', () => {
  it('redirects legacy /products/new to /products/create', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET categories': () => ({ body: [] }),
      'GET condition-nodes': () => ({ body: [] }),
      'GET suppliers/options': () => ({ body: [] }),
    });

    const { address } = openAdmin('/products/new');
    expect(await screen.findByRole('heading', { name: 'Thêm sản phẩm' })).toBeInTheDocument();
    expect(address()).toBe('/products/create');
  });

  it('maps legacy finance ?tab=payments to the differences reconciliation tab', () => {
    const query = readFinanceQuery(new URLSearchParams('tab=payments'));
    expect(query.tab).toBe('differences');
  });

  it('links back to the product list from the stock report page', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET products/stats': () => ({
        body: {
          totals: {
            stock: 10,
            inStock: 4,
            outOfStock: 1,
            products: 5,
            models: 4,
            names: 4,
            brands: 1,
            averageDaysInStock: 12,
            costVnd: 5_000_000,
            sellingValueVnd: 7_500_000,
            listValueVnd: 8_000_000,
            withoutCost: 0,
          },
          brands: [],
          conditions: [],
        },
      }),
    });

    openAdmin('/products/report');
    expect(await screen.findByRole('link', { name: 'Danh sách mô hình' })).toHaveAttribute('href', '/products');
  });

  it('exposes visible keyboard focus styles on the top-bar alert button', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET categories': () => ({ body: [] }),
    });

    openAdmin('/categories');
    const bell = await screen.findByRole('button', { name: 'Thông báo' });
    expect(bell.className).toContain('focus-visible:outline-2');
  });

  it('hides ownership verification from admins without compliance scope', async () => {
    stubAdminApi(productAnswers([]));
    openAdmin('/products/5');
    await userEvent.click(await screen.findByRole('tab', { name: 'Nhận cọc giữ hàng' }));
    expect(await screen.findByRole('heading', { name: 'Nhận cọc giữ hàng' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lưu xác minh' })).not.toBeInTheDocument();
  });

  it('shows ownership verification to admins with compliance scope', async () => {
    stubAdminApi(productAnswers(['compliance']));
    openAdmin('/products/5');
    await userEvent.click(await screen.findByRole('tab', { name: 'Nhận cọc giữ hàng' }));
    expect(await screen.findByRole('button', { name: 'Lưu xác minh' })).toBeInTheDocument();
  });

  it('links hold and pawn refunds directly to their detail pages', async () => {
    const baseRefund = {
      status: 'requested' as const,
      amountVnd: 200_000,
      account: { bank: '970436', number: '0123456789', holder: 'NGUYEN VAN A' },
      paidFrom: false,
      reason: 'Khách yêu cầu hoàn',
      externalReference: null,
      version: 1,
      payout: null,
      history: [],
      createdAt: '2026-04-01T09:00:00.000Z',
    };
    stubAdminApi({
      'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['finance'] } }),
      'GET refunds': () => ({
        body: {
          isManual: false,
          isPayoutEnabled: true,
          isAutomatic: false,
          nextBefore: null,
          refunds: [
            { ...baseRefund, id: 10, purpose: 'hold_refund', entityId: 41 },
            { ...baseRefund, id: 11, purpose: 'pawn_credit_refund', entityId: 52 },
          ],
        },
      }),
    });

    openAdmin('/finance/refunds');
    expect(await screen.findByRole('link', { name: '#41' })).toHaveAttribute('href', '/reservations/41');
    expect(screen.getByRole('link', { name: '#52' })).toHaveAttribute('href', '/pawn/52');
  });

  it('redirects staff away from the admin-only product photo-text page', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('STAFF') }),
      'GET products/9': () => ({ body: product() }),
      'GET marketing/products/9/photo-text': () => refusal(403, 'FORBIDDEN'),
      'GET orders': () => ({ body: { items: [], page: 1, perPage: 20, total: 0 } }),
      'GET orders/stats': () => ({
        body: {
          toConfirm: 0,
          processing: 0,
          shipping: 0,
          unpaidOrders: 0,
          receivableVnd: 0,
          cancellationRequests: 0,
        },
      }),
    });

    const { address } = openAdmin('/products/9/photo-text');
    expect(await screen.findByRole('heading', { name: 'Đơn hàng' })).toBeInTheDocument();
    expect(address()).toBe('/orders');
  });
});
