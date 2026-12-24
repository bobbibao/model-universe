import { Button, EmptyState } from '@mu/ui';
import { Navigate, useLocation, useRevalidator, useRouteError } from 'react-router';
import { signInPath } from '../features/session/return-path';
import { ApiProblem, problemMessage } from '../lib/api-problem';

/** In place of one page, inside the frame, when its data did not load. */
export const PageProblem = () => {
  const error = useRouteError();
  const { pathname, search } = useLocation();
  const { state, revalidate } = useRevalidator();
  const status = error instanceof ApiProblem ? error.status : undefined;

  if (status === 401) return <Navigate to={signInPath(`${pathname}${search}`)} replace />;
  return (
    <EmptyState
      iconName="alert"
      title={status === 404 ? 'Không tìm thấy' : 'Chưa tải được trang này'}
      description={problemMessage(error)}
      action={
        <Button isLoading={state === 'loading'} onClick={() => void revalidate()}>
          Thử lại
        </Button>
      }
    />
  );
};
