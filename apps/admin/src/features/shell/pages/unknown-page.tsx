import { Button, EmptyState } from '@mu/ui';
import { Link, useOutletContext } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { homeOf } from '../utils/navigation';

/** An address without a page of its own. */
export const UnknownPage = () => {
  const session = useOutletContext<IAdminSession>();
  return (
    <EmptyState
      iconName="search"
      titleAs="h1"
      title="Không tìm thấy trang"
      description="Trang bạn tìm không tồn tại hoặc đã được di chuyển."
      action={
        <Button asChild>
          <Link to={homeOf(session)}>Về trang chính</Link>
        </Button>
      }
    />
  );
};
