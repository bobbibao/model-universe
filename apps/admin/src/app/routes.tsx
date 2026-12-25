import type { ComponentType } from 'react';
import { type LoaderFunction, Navigate, type RouteObject, type ShouldRevalidateFunction } from 'react-router';
import { loadSession } from '../features/session/session';
import { HomeRedirect } from '../features/shell/home-redirect';
import { UnknownPage } from '../features/shell/unknown-page';
import { ErrorPage } from './error-page';
import { LoadingPage } from './loading-page';
import { PageAccess } from './page-access';
import { PageProblem } from './page-problem';

interface IPage {
  readonly path: string;
  /** Each page is a file of its own that the browser fetches when somebody opens it. */
  readonly load: () => Promise<{
    readonly loader?: LoaderFunction;
    readonly shouldRevalidate?: ShouldRevalidateFunction;
    readonly Page: ComponentType;
  }>;
}

/** The pages with a screen of their own here. */
const pages: readonly IPage[] = [
  { path: '/products', load: () => import('../features/products/product-list-page') },
  { path: '/products/create', load: () => import('../features/products/product-create-page') },
  { path: '/products/report', load: () => import('../features/products/stock-report-page') },
  { path: '/products/conditions', load: () => import('../features/conditions/condition-library-page') },
  { path: '/products/:productId', load: () => import('../features/products/product-edit-page') },
  { path: '/products/:productId/photo-text', load: () => import('../features/marketing/photo-text-page') },
  { path: '/categories', load: () => import('../features/categories/category-list-page') },
  { path: '/stock', load: () => import('../features/stock/stock-page') },
  { path: '/suppliers', load: () => import('../features/suppliers/supplier-list-page') },
  { path: '/agent/inbox', load: () => import('../features/agent/inbox-page') },
  { path: '/agent/threads/:proposalId', load: () => import('../features/agent/proposal-page') },
  { path: '/agent/copilot', load: () => import('../features/agent/copilot-page') },
  { path: '/agent/tasks', load: () => import('../features/agent/task-list-page') },
  { path: '/agent/activity', load: () => import('../features/agent/activity-page') },
  { path: '/agent/impact', load: () => import('../features/agent/impact-page') },
  { path: '/agent/knowledge', load: () => import('../features/agent/case-library-page') },
  { path: '/agent/audit', load: () => import('../features/agent/action-log-page') },
  { path: '/agent/settings', load: () => import('../features/agent/settings-page') },
  { path: '/agent/assistant', load: () => import('../features/agent/assistant-page') },
  { path: '/agent/growth', load: () => import('../features/marketing/growth-page') },
  { path: '/agent/campaigns', load: () => import('../features/marketing/agent-campaign-page') },
  { path: '/agent/market', load: () => import('../features/market/market-page') },
  { path: '/coupons', load: () => import('../features/coupons/coupon-list-page') },
  { path: '/loyalty', load: () => import('../features/loyalty/loyalty-page') },
  { path: '/loyalty/claims/:claimId', load: () => import('../features/loyalty/claim-page') },
  { path: '/recommendations', load: () => import('../features/recommendations/recommendations-page') },
  { path: '/marketing', load: () => import('../features/marketing/draft-list-page') },
  { path: '/marketing/new', load: () => import('../features/marketing/draft-page') },
  { path: '/marketing/:draftId', load: () => import('../features/marketing/draft-page') },
  { path: '/orders', load: () => import('../features/orders/order-list-page') },
  { path: '/orders/new', load: () => import('../features/orders/direct-sale-page') },
  { path: '/orders/:orderId', load: () => import('../features/orders/order-page') },
  { path: '/reservations', load: () => import('../features/holds/hold-list-page') },
  { path: '/reservations/:holdId', load: () => import('../features/holds/hold-page') },
  { path: '/returns', load: () => import('../features/returns/return-list-page') },
  { path: '/returns/:returnId', load: () => import('../features/returns/return-page') },
  { path: '/partners', load: () => import('../features/partners/partner-list-page') },
  { path: '/partners/:partnerId', load: () => import('../features/partners/partner-page') },
  { path: '/partner-listings', load: () => import('../features/partners/listing-list-page') },
  { path: '/partner-listings/:listingId', load: () => import('../features/partners/listing-page') },
  { path: '/buyback', load: () => import('../features/buyback/buyback-list-page') },
  { path: '/buyback/:requestId', load: () => import('../features/buyback/buyback-page') },
  { path: '/pawn', load: () => import('../features/pawn/pawn-list-page') },
  { path: '/pawn/:contractId', load: () => import('../features/pawn/pawn-page') },
  { path: '/dashboard', load: () => import('../features/reports/dashboard-page') },
  { path: '/analytics', load: () => import('../features/reports/analytics-page') },
  { path: '/finance', load: () => import('../features/finance/finance-page') },
  { path: '/pricing', load: () => import('../features/pricing/price-tools-page') },
  { path: '/pricing/approvals', load: () => import('../features/pricing/price-approvals-page') },
  { path: '/pricing/reconciliation', load: () => import('../features/pricing/reconciliation-page') },
  { path: '/sales', load: () => import('../features/sales/sales-page') },
  { path: '/commerce/policies', load: () => import('../features/policies/policies-page') },
  { path: '/shipping', load: () => import('../features/shipping/setup-page') },
  { path: '/shipping/print', load: () => import('../features/shipping/print-page') },
  { path: '/finance/refunds', load: () => import('../features/refunds/refund-list-page') },
  { path: '/alerts', load: () => import('../features/alerts/alert-page') },
  { path: '/incidents', load: () => import('../features/audit/incident-page') },
  { path: '/customers', load: () => import('../features/customers/customer-list-page') },
  { path: '/customers/:userId', load: () => import('../features/customers/customer-page') },
  { path: '/contacts', load: () => import('../features/customers/contact-list-page') },
  { path: '/audit', load: () => import('../features/audit/audit-page') },
];

export const routes: RouteObject[] = [
  {
    path: '/login',
    loader: loadSession,
    lazy: async () => {
      const { SignInPage } = await import('../features/sign-in/sign-in-page');
      return { Component: SignInPage };
    },
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <LoadingPage />,
  },
  {
    path: '/',
    loader: loadSession,
    // Re-check the session after signing in or on explicit revalidation, not on every page click.
    shouldRevalidate: ({ currentUrl, nextUrl }) => currentUrl.pathname === '/login' || currentUrl.href === nextUrl.href,
    lazy: async () => {
      const { AdminShell } = await import('../features/shell/admin-shell');
      return { Component: AdminShell };
    },
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <LoadingPage />,
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: '/products/new', element: <Navigate to="/products/create" replace /> },
      ...pages.map(({ path, load }) => ({
        path,
        lazy: async () => {
          const { loader, shouldRevalidate, Page } = await load();
          const Component = () => (
            <PageAccess>
              <Page />
            </PageAccess>
          );
          return { Component, ...(loader && { loader }), ...(shouldRevalidate && { shouldRevalidate }) };
        },
        errorElement: (
          <PageAccess>
            <PageProblem />
          </PageAccess>
        ),
      })),
      { path: '*', element: <UnknownPage /> },
    ],
  },
];
