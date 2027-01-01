import { Button, EmptyState } from '@mu/ui';
import { Link, Navigate, useLocation, useRevalidator, useRouteError } from 'react-router';
import { signInPath } from '../features/session/utils/return-path';
import { ApiProblem, problemMessage } from '../lib/api/api-problem';
import { isPageCrash, useReportedError } from './use-reported-error';

const CRASH_DESCRIPTION = 'Trang vừa gặp sự cố bất ngờ. Hãy thử lại hoặc quay về trang chủ.';

/** In place of one page, inside the frame, when its data did not load or it failed to draw. */
export const PageProblem = () => {
  const error = useRouteError();
  const { pathname, search } = useLocation();
  const { state, revalidate } = useRevalidator();
  const reference = useReportedError(error);
  const status = error instanceof ApiProblem ? error.status : undefined;
  const isCrash = isPageCrash(error);

  if (status === 401) return <Navigate to={signInPath(`${pathname}${search}`)} replace />;
  const isForbidden = status === 403;
  const isFinal = isForbidden || status === 404;
  return (
    <EmptyState
      iconName="alert"
      titleAs="h1"
      title={
        status === 404
          ? 'Không tìm thấy'
          : isForbidden
            ? 'Không có quyền truy cập'
            : isCrash
              ? 'Đã có lỗi xảy ra'
              : 'Chưa tải được trang này'
      }
      description={
        <>
          <span>{isCrash ? CRASH_DESCRIPTION : problemMessage(error)}</span>
          {reference ? (
            <span className="mt-2 block text-xs text-muted dark:text-bodydark">Mã lỗi: {reference}</span>
          ) : null}
        </>
      }
      action={
        isFinal ? (
          <Button asChild>
            <Link to="/">Về trang chủ</Link>
          </Button>
        ) : (
          <Button isLoading={state === 'loading'} onClick={() => void revalidate()}>
            Thử lại
          </Button>
        )
      }
      secondaryAction={
        isFinal ? undefined : (
          <Button asChild variant="secondary">
            <Link to="/">Về trang chủ</Link>
          </Button>
        )
      }
    />
  );
};
