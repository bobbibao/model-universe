import { Navigate, useOutletContext } from 'react-router';
import type { IAdminSession } from '../session/session';
import { homeOf } from './navigation';

export const HomeRedirect = () => {
  const { role } = useOutletContext<IAdminSession>();
  return <Navigate to={homeOf(role)} replace />;
};
