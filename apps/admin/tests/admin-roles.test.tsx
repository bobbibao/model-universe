import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { destinationsOf, mayOpenPath, menuOf } from '../src/features/shell/utils/navigation';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';
import { reportOf } from './report-fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

const sessionOf = (role: 'ADMIN' | 'STAFF', scopes: readonly string[] = [], isOwner = false) => ({
  role,
  isOwner,
  scopes,
});

describe('admin role and scope access', () => {
  it('hides /finance/refunds from navigation and route guard unless admin has finance scope or is owner', () => {
    const plainAdmin = sessionOf('ADMIN', []);
    const complianceAdmin = sessionOf('ADMIN', ['compliance']);
    const financeAdmin = sessionOf('ADMIN', ['finance']);
    const owner = sessionOf('ADMIN', [], true);
    const staff = sessionOf('STAFF', []);

    expect(mayOpenPath(plainAdmin, '/finance/refunds')).toBe(false);
    expect(mayOpenPath(complianceAdmin, '/finance/refunds')).toBe(false);
    expect(mayOpenPath(staff, '/finance/refunds')).toBe(false);
    expect(mayOpenPath(financeAdmin, '/finance/refunds')).toBe(true);
    expect(mayOpenPath(owner, '/finance/refunds')).toBe(true);

    expect(destinationsOf(complianceAdmin).some(({ path }) => path === '/finance/refunds')).toBe(false);
    expect(destinationsOf(financeAdmin).some(({ path }) => path === '/finance/refunds')).toBe(true);

    const complianceLinks = menuOf(complianceAdmin, undefined).flatMap(({ items }) =>
      items.flatMap((item) => item.children ?? [item]),
    );
    expect(complianceLinks.some(({ href }) => href === '/finance/refunds')).toBe(false);
  });

  it('redirects an admin without finance scope away from /finance/refunds to /dashboard', async () => {
    stubAdminApi({
      'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['compliance'] } }),
      'GET refunds': () => refusal(403, 'FINANCE_SCOPE_REQUIRED'),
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
      'GET reports/waiting-work': () => ({
        body: {
          ...{ returns: 0, holds: 0, buybacks: 0, pawns: 0, partners: 0, partnerListings: 0, contacts: 0 },
          ...{ pointClaims: 0, priceApprovals: 0, applicationProposals: 0 },
        },
      }),
      'GET notifications/alerts': () => ({ body: { items: [], page: 1, perPage: 1, total: 0 } }),
      'GET products': () => ({
        body: {
          items: [],
          page: 1,
          perPage: 1,
          total: 0,
          summary: { models: 0, products: 0, stock: 0, stockLevels: [] },
        },
      }),
      'GET reports/business': () => ({ body: reportOf() }),
    });

    const { address } = openAdmin('/finance/refunds');
    expect(await screen.findByRole('heading', { name: 'Bảng điều hành' })).toBeInTheDocument();
    expect(address()).toBe('/dashboard');
  });

  it('shows unbooked_refund as plain text without link for admins lacking finance scope', async () => {
    stubAdminApi({
      'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['compliance'] } }),
      'GET finance/differences': () => ({
        body: [{ kind: 'unbooked_refund', recordId: 55, productId: null, expected: 200_000, actual: 0 }],
      }),
    });

    openAdmin('/finance?tab=differences');
    expect(await screen.findByText('Hồ sơ hoàn #55')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Hồ sơ hoàn #55' })).not.toBeInTheDocument();
  });

  it('shows compliance scope notice on pawn policy for admins without compliance scope', async () => {
    stubAdminApi({
      'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['finance'] } }),
      'GET policies': () => ({ body: { items: [], page: 1, perPage: 1, total: 0 } }),
    });

    openAdmin('/commerce/policies?name=pawn');
    expect(await screen.findByText('Chỉ quản trị viên duyệt được chính sách cầm cố.')).toBeInTheDocument();
  });

  it('shows dedicated 403 title without retry button when a loader returns forbidden', async () => {
    stubAdminApi({
      'GET me': () => ({ body: { ...signedIn('ADMIN'), scopes: ['finance'] } }),
      'GET refunds': () => refusal(403, 'FINANCE_SCOPE_REQUIRED'),
    });

    openAdmin('/finance/refunds');
    expect(await screen.findByRole('heading', { name: 'Không có quyền truy cập' })).toBeInTheDocument();
    expect(screen.getByText('Việc này chỉ quản trị viên làm được.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
  });

  it('says that an admin may do everything, with nothing to choose', async () => {
    const me = signedIn('ADMIN', true);
    stubAdminApi({
      'GET me': () => ({ body: me }),
      'GET users/7/profile': () => ({
        body: {
          account: {
            id: 7,
            email: me.user.email,
            firstName: 'Lan',
            lastName: 'Trần',
            phone: null,
            address: null,
            gender: null,
            birthDate: null,
            role: 'ADMIN',
            status: 'ACTIVE',
            emailVerifiedAt: null,
            createdAt: '2026-12-01T00:00:00.000Z',
          },
          stats: {
            orders: 0,
            delivered: 0,
            open: 0,
            cancelled: 0,
            spentVnd: 0,
            averageOrderVnd: 0,
            discountVnd: 0,
            lastDeliveredAt: null,
            returns: 0,
            wishlist: 0,
          },
          orders: [],
          topProducts: [],
          phones: [],
          addresses: [],
          loyalty: {
            available: 0,
            lifetime: 0,
            tier: { name: 'MEMBER', points: 0 },
            nextTier: null,
            history: [],
          },
          vouchers: [],
          holds: [],
          returns: [],
          messages: [],
        },
      }),
    });

    openAdmin('/customers/7');
    expect(
      await screen.findByText(
        'Quản trị viên làm được mọi việc. Không ai đổi vai trò, khóa hay đặt lại xác thực của quản trị viên chính.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lưu quyền' })).not.toBeInTheDocument();
  });
});
