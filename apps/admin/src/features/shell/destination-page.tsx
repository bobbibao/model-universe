import { Button, EmptyState } from '@mu/ui';
import { Link, Navigate, useLocation, useOutletContext } from 'react-router';
import type { IAdminSession } from '../session/session';
import { findDestination, homeOf, mayOpenPath } from './navigation';

/** An address without a page of its own here: not moved from today's admin yet, not this person's, or unknown. */
export const DestinationPage = () => {
  const { role } = useOutletContext<IAdminSession>();
  const destination = findDestination(useLocation().pathname);
  const home = homeOf(role);

  if (!destination) {
    return (
      <EmptyState
        iconName="search"
        title="Không tìm thấy trang"
        description="Trang bạn tìm không tồn tại hoặc đã được di chuyển."
        action={
          <Button asChild>
            <Link to={home}>Về trang chính</Link>
          </Button>
        }
      />
    );
  }
  if (!mayOpenPath(role, destination.path)) return <Navigate to={home} replace />;
  return (
    <EmptyState
      iconName="clock"
      title={destination.label}
      description="Màn hình này chưa có ở trang quản trị mới. Trong lúc chờ, bạn vẫn dùng trang quản trị hiện tại."
    />
  );
};
