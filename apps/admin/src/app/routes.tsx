import type { ComponentType } from 'react';
import {
  type LoaderFunction,
  Navigate,
  type RouteObject,
  type ShouldRevalidateFunction,
  useLocation,
} from 'react-router';
import { loadSession } from '../features/session/utils/session';
import { HomeRedirect } from '../features/shell/components/home-redirect';
import { UnknownPage } from '../features/shell/pages/unknown-page';
import { ErrorPage } from './error-page';
import { LoadingPage, LoadingWorkspace } from './loading-page';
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

/** Where the pages of the agent were in the shop before; bookmarks and old messages lead there. */
const MovedToAi = () => {
  const { pathname, search } = useLocation();
  return <Navigate to={`${pathname.replace(/^\/agent/, '/ai')}${search}`} replace />;
};

/** The pages with a screen of their own here. */
const pages: readonly IPage[] = [
  { path: '/products', load: () => import('../features/products/pages/product-list-page') },
  { path: '/products/create', load: () => import('../features/products/pages/product-create-page') },
  { path: '/products/report', load: () => import('../features/products/pages/stock-report-page') },
  { path: '/products/conditions', load: () => import('../features/conditions/pages/condition-library-page') },
  { path: '/products/:productId', load: () => import('../features/products/pages/product-edit-page') },
  { path: '/products/:productId/photo-text', load: () => import('../features/marketing/pages/photo-text-page') },
  { path: '/categories', load: () => import('../features/categories/pages/category-list-page') },
  { path: '/parts', load: () => import('../features/parts/pages/part-list-page') },
  { path: '/parts/new', load: () => import('../features/parts/pages/part-create-page') },
  { path: '/parts/categories', load: () => import('../features/parts/pages/part-category-page') },
  { path: '/parts/models', load: () => import('../features/parts/pages/part-model-page') },
  { path: '/parts/stock', load: () => import('../features/parts/pages/part-stock-page') },
  { path: '/parts/:partId', load: () => import('../features/parts/pages/part-edit-page') },
  { path: '/stock', load: () => import('../features/stock/pages/stock-page') },
  { path: '/suppliers', load: () => import('../features/suppliers/pages/supplier-list-page') },
  { path: '/ai', load: () => import('../features/ai/pages/overview-page') },
  { path: '/ai/inbox', load: () => import('../features/ai/pages/inbox-page') },
  { path: '/ai/threads/:proposalId', load: () => import('../features/ai/pages/proposal-page') },
  { path: '/ai/copilot', load: () => import('../features/ai/pages/copilot-page') },
  { path: '/ai/tasks', load: () => import('../features/ai/pages/task-list-page') },
  { path: '/ai/activity', load: () => import('../features/ai/pages/activity-page') },
  { path: '/ai/impact', load: () => import('../features/ai/pages/impact-page') },
  { path: '/ai/knowledge', load: () => import('../features/ai/pages/case-library-page') },
  { path: '/ai/audit', load: () => import('../features/ai/pages/action-log-page') },
  { path: '/ai/settings', load: () => import('../features/ai/pages/settings-page') },
  { path: '/ai/assistant', load: () => import('../features/ai/pages/assistant-page') },
  { path: '/ai/growth', load: () => import('../features/ai/pages/growth-page') },
  { path: '/ai/campaigns', load: () => import('../features/ai/pages/agent-campaign-page') },
  { path: '/ai/mcp', load: () => import('../features/ai/pages/mcp-page') },
  { path: '/ai/connections', load: () => import('../features/connections/pages/connection-list-page') },
  {
    path: '/ai/connections/proposals',
    load: () => import('../features/connections/pages/application-proposal-page'),
  },
  {
    path: '/ai/connections/allow/:requestId',
    load: () => import('../features/connections/pages/connection-request-page'),
  },
  {
    path: '/ai/connections/confirm/:changeId',
    load: () => import('../features/connections/pages/confirm-change-page'),
  },
  {
    path: '/ai/connections/:connectionId',
    load: () => import('../features/connections/pages/connection-scopes-page'),
  },
  { path: '/ai/market', load: () => import('../features/ai/pages/market-page') },
  { path: '/coupons', load: () => import('../features/coupons/pages/coupon-list-page') },
  { path: '/free-shipping', load: () => import('../features/free-shipping/pages/free-shipping-page') },
  { path: '/loyalty', load: () => import('../features/loyalty/pages/loyalty-page') },
  { path: '/loyalty/wheel', load: () => import('../features/wheel/pages/wheel-page') },
  { path: '/loyalty/claims/:claimId', load: () => import('../features/loyalty/pages/claim-page') },
  { path: '/recommendations', load: () => import('../features/recommendations/pages/recommendations-page') },
  { path: '/marketing', load: () => import('../features/marketing/pages/draft-list-page') },
  { path: '/marketing/new', load: () => import('../features/marketing/pages/draft-page') },
  { path: '/marketing/:draftId', load: () => import('../features/marketing/pages/draft-page') },
  { path: '/orders', load: () => import('../features/orders/pages/order-list-page') },
  { path: '/orders/new', load: () => import('../features/orders/pages/direct-sale-page') },
  { path: '/orders/:orderId', load: () => import('../features/orders/pages/order-page') },
  { path: '/reservations', load: () => import('../features/holds/pages/hold-list-page') },
  { path: '/reservations/:holdId', load: () => import('../features/holds/pages/hold-page') },
  { path: '/returns', load: () => import('../features/returns/pages/return-list-page') },
  { path: '/returns/new', load: () => import('../features/returns/pages/new-complaint-page') },
  { path: '/returns/:returnId', load: () => import('../features/returns/pages/return-page') },
  { path: '/partners', load: () => import('../features/partners/pages/partner-list-page') },
  { path: '/partners/:partnerId', load: () => import('../features/partners/pages/partner-page') },
  { path: '/partner-listings', load: () => import('../features/partners/pages/listing-list-page') },
  { path: '/partner-listings/:listingId', load: () => import('../features/partners/pages/listing-page') },
  { path: '/buyback', load: () => import('../features/buyback/pages/buyback-list-page') },
  { path: '/buyback/:requestId', load: () => import('../features/buyback/pages/buyback-page') },
  { path: '/pawn', load: () => import('../features/pawn/pages/pawn-list-page') },
  { path: '/pawn/:contractId', load: () => import('../features/pawn/pages/pawn-page') },
  { path: '/dashboard', load: () => import('../features/reports/pages/dashboard-page') },
  { path: '/analytics', load: () => import('../features/reports/pages/analytics-page') },
  { path: '/finance', load: () => import('../features/finance/pages/finance-page') },
  { path: '/finance/capital', load: () => import('../features/capital/pages/capital-page') },
  { path: '/finance/capital/weeks/:weekStart', load: () => import('../features/capital/pages/week-page') },
  { path: '/pricing', load: () => import('../features/pricing/pages/price-tools-page') },
  { path: '/pricing/approvals', load: () => import('../features/pricing/pages/price-approvals-page') },
  { path: '/pricing/reconciliation', load: () => import('../features/pricing/pages/reconciliation-page') },
  { path: '/sales', load: () => import('../features/sales/pages/sales-page') },
  { path: '/gifts', load: () => import('../features/gifts/pages/gifts-page') },
  { path: '/commerce/policies', load: () => import('../features/policies/pages/policies-page') },
  { path: '/shipping', load: () => import('../features/shipping/pages/setup-page') },
  { path: '/shipping/print', load: () => import('../features/shipping/pages/print-page') },
  { path: '/finance/refunds', load: () => import('../features/refunds/pages/refund-list-page') },
  { path: '/alerts', load: () => import('../features/alerts/pages/alert-page') },
  { path: '/incidents', load: () => import('../features/audit/pages/incident-page') },
  { path: '/customers', load: () => import('../features/customers/pages/customer-list-page') },
  { path: '/customers/:userId', load: () => import('../features/customers/pages/customer-page') },
  { path: '/contacts', load: () => import('../features/customers/pages/contact-list-page') },
  { path: '/appearance', load: () => import('../features/appearance/pages/appearance-page') },
  { path: '/audit', load: () => import('../features/audit/pages/audit-page') },
];

/**
 * Fetches the files of the pages one by one while nothing else is going on, so that the first press on a page in the
 * menu waits for its figures alone.
 */
export const warmPages = async (): Promise<void> => {
  for (const { load } of pages) {
    await new Promise((resolve) => {
      if ('requestIdleCallback' in window) requestIdleCallback(resolve, { timeout: 2000 });
      else setTimeout(resolve, 60);
    });
    // Whoever opens the page sees what is wrong with it.
    await load().catch(() => undefined);
  }
};

export const routes: RouteObject[] = [
  {
    path: '/login',
    loader: loadSession,
    lazy: async () => {
      const { SignInPage } = await import('../features/sign-in/pages/sign-in-page');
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
      const { AdminShell } = await import('../features/shell/components/admin-shell');
      return { Component: AdminShell };
    },
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <LoadingWorkspace />,
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: '/products/new', element: <Navigate to="/products/create" replace /> },
      { path: '/agent/*', element: <MovedToAi /> },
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
