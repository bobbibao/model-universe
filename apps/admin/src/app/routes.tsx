import type { RouteObject } from 'react-router';
import { loadSession } from '../features/session/session';
import { AdminShell } from '../features/shell/admin-shell';
import { DestinationPage } from '../features/shell/destination-page';
import { HomeRedirect } from '../features/shell/home-redirect';
import { SignInPage } from '../features/sign-in/sign-in-page';
import { ErrorPage } from './error-page';
import { LoadingPage } from './loading-page';

/** A page that moves here gets its own route above `*`, which answers for the pages that have not moved yet. */
export const routes: RouteObject[] = [
  {
    path: '/login',
    loader: loadSession,
    element: <SignInPage />,
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <LoadingPage />,
  },
  {
    path: '/',
    loader: loadSession,
    element: <AdminShell />,
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <LoadingPage />,
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: '*', element: <DestinationPage /> },
    ],
  },
];
