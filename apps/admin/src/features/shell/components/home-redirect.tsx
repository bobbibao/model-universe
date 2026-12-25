import { Navigate, useOutletContext } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { homeOf } from '../utils/navigation';

export const HomeRedirect = () => {
  const { role } = useOutletContext<IAdminSession>();
  return <Navigate to={homeOf(role)} replace />;
};
