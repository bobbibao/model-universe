import type { ReactNode } from 'react';
import { Navigate, useLocation, useOutletContext } from 'react-router';
import type { IAdminSession } from '../features/session/session';
import { findDestination, homeOf, mayOpenPath } from '../features/shell/navigation';

/** Sends staff away from a page that is not in their menu, also when the server would answer them. */
export const PageAccess = ({ children }: { readonly children: ReactNode }) => {
  const { role } = useOutletContext<IAdminSession>();
  const destination = findDestination(useLocation().pathname);
  return destination && mayOpenPath(role, destination.path) ? children : <Navigate to={homeOf(role)} replace />;
};
