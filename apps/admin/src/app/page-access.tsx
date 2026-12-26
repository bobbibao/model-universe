import type { ReactNode } from 'react';
import { Navigate, useLocation, useOutletContext } from 'react-router';
import type { IAdminSession } from '../features/session/utils/session';
import { findDestination, homeOf, mayOpenPath } from '../features/shell/utils/navigation';

const isAdminOnlySubpage = (pathname: string): boolean => /^\/products\/[^/]+\/photo-text(?:\/|$)/.test(pathname);

/** Sends staff away from a page that is not in their menu, also when the server would answer them. */
export const PageAccess = ({ children }: { readonly children: ReactNode }) => {
  const session = useOutletContext<IAdminSession>();
  const { role } = session;
  const { pathname } = useLocation();
  const destination = findDestination(pathname);
  const canOpen =
    destination !== undefined &&
    mayOpenPath(session, destination.path) &&
    (role === 'ADMIN' || !isAdminOnlySubpage(pathname));
  return canOpen ? children : <Navigate to={homeOf(session)} replace />;
};
