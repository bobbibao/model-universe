import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { slicePage } from '../src/lib/utils/page-slice';
import { signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';
import { reportOf } from './report-fixtures';

vi.mock('react-apexcharts', () => ({ default: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
});

const EMPTY_STATS = {
  toConfirm: 0,
  processing: 0,
  shipping: 0,
  unpaidOrders: 0,
  receivableVnd: 0,
  cancellationRequests: 0,
};

const holdRow = (id: number, status: 'holding' | 'completed' = 'holding') => ({
  id,
  status,
  productId: id,
  productName: `Mô hình giữ ${id}`,
  quantity: 1,
  customer: { id, name: `Khách ${id}`, phone: '0900000001' },
  paidVnd: 100_000,
  totalVnd: 500_000,
  expiresAt: '2026-12-30T10:00:00.000Z',
  isDisputed: false,
  needsReconciliation: false,
  createdAt: '2026-12-24T03:00:00.000Z',
});

describe('admin loading and speed', () => {
  it('calls GET me only once when opening the dashboard', async () => {
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET orders/stats': () => ({ body: EMPTY_STATS }),
      'GET products': () => ({ body: { items: [], page: 1, perPage: 1, total: 0, summary: { stockLevels: [] } } }),
      'GET reports/waiting-work': () => ({
        body: {
          ...{ returns: 0, holds: 0, buybacks: 0, pawns: 0, partners: 0, partnerListings: 0, contacts: 0 },
          ...{ pointClaims: 0, priceApprovals: 0, applicationProposals: 0 },
        },
      }),
      'GET notifications/alerts': () => ({ body: { items: [], page: 1, perPage: 1, total: 0 } }),
      'GET reports/business': () => ({ body: reportOf() }),
      'GET refunds': () => ({ body: { refunds: [], nextBefore: null, isManual: true, isPayoutEnabled: false } }),
      'POST agent/server/threads/search': () => ({ body: [{ thread_id: 't1' }, { thread_id: 't2' }] }),
    });

    openAdmin('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Bảng điều hành' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: '2 đề xuất của AI chờ duyệt' })).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'GET me')).toHaveLength(1);
  });

  it('does not re-fetch GET me when navigating between pages', async () => {
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET categories': () => ({ body: [] }),
      'GET orders': () => ({ body: { items: [], page: 1, perPage: 20, total: 0 } }),
      'GET orders/stats': () => ({ body: EMPTY_STATS }),
      'POST agent/server/threads/search': () => ({ body: [] }),
    });
    const user = userEvent.setup();

    openAdmin('/categories');
    expect(await screen.findByRole('heading', { name: 'Nhóm sản phẩm' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đơn hàng', expanded: false }));
    await user.click(screen.getByRole('link', { name: 'Đơn hàng' }));
    expect(await screen.findByRole('heading', { name: 'Đơn hàng' })).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'GET me')).toHaveLength(1);
  });

  it('paginates holds client-side and skips redundant fetches when filtering or paging', async () => {
    const holds = Array.from({ length: 30 }, (_, index) => holdRow(index + 1, index < 27 ? 'holding' : 'completed'));
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET reservations': () => ({ body: holds }),
      'POST agent/server/threads/search': () => ({ body: [] }),
    });
    const user = userEvent.setup();

    openAdmin('/reservations');
    expect(await screen.findByRole('link', { name: 'H1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H10' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'H11' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trang 2' }));
    expect(await screen.findByRole('link', { name: 'H11' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H20' })).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'GET reservations')).toHaveLength(1);
  });

  it('fetches contacts only once when already viewing NEW messages without a search query', async () => {
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET contacts': () => ({ body: { items: [], page: 1, perPage: 20, total: 4 } }),
      'POST agent/server/threads/search': () => ({ body: [] }),
    });

    openAdmin('/contacts?status=NEW');
    expect(await screen.findByText('4 tin mới')).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'GET contacts')).toHaveLength(1);
  });

  it('clamps out-of-range page numbers cleanly in slicePage', () => {
    const page = slicePage([1, 2, 3, 4, 5], 9, 2);
    expect(page).toEqual({ items: [5], pagination: { page: 3, total: 5, totalPages: 3 } });
  });
});
