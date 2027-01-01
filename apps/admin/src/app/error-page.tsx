import { Button, EmptyState } from '@mu/ui';
import { Link, useRevalidator, useRouteError } from 'react-router';
import { problemMessage } from '../lib/api/api-problem';
import { isPageCrash, useReportedError } from './use-reported-error';

const CRASH_DESCRIPTION = 'Trang vừa gặp sự cố bất ngờ. Hãy thử lại hoặc quay về trang chủ.';

/** Instead of a page whose data did not load or that failed while it was drawn. */
export const ErrorPage = () => {
  const error = useRouteError();
  const { state, revalidate } = useRevalidator();
  const reference = useReportedError(error);
  const description = isPageCrash(error) ? CRASH_DESCRIPTION : problemMessage(error);
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream p-4 text-ink dark:bg-boxdark-2 dark:text-bodydark1">
      <title>Đã có lỗi xảy ra | Model Universe</title>
      <EmptyState
        iconName="alert"
        titleAs="h1"
        title="Đã có lỗi xảy ra"
        description={
          <>
            <span>{description}</span>
            {reference ? (
              <span className="mt-2 block text-xs text-muted dark:text-bodydark">Mã lỗi: {reference}</span>
            ) : null}
          </>
        }
        action={
          <Button
            isLoading={state === 'loading'}
            onClick={() => {
              void revalidate();
            }}
          >
            Thử lại
          </Button>
        }
        secondaryAction={
          <Button asChild variant="secondary">
            <Link to="/">Về trang chủ</Link>
          </Button>
        }
      />
    </main>
  );
};
