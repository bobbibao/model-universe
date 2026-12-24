import { Button, EmptyState } from '@mu/ui';
import { useRevalidator, useRouteError } from 'react-router';
import { problemMessage } from '../lib/api-problem';

/** Instead of a page whose data did not load or that failed while it was drawn. */
export const ErrorPage = () => {
  const error = useRouteError();
  const { state, revalidate } = useRevalidator();
  return (
    <main className="flex min-h-screen items-center justify-center bg-whiten p-4 dark:bg-boxdark-2 dark:text-bodydark1">
      <title>Đã có lỗi xảy ra | Model Universe</title>
      <EmptyState
        iconName="alert"
        title="Đã có lỗi xảy ra"
        description={problemMessage(error)}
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
      />
    </main>
  );
};
