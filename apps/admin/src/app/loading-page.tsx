import { Skeleton, Spinner } from '@mu/ui';
import { useLocation } from 'react-router';
import { isMenuSavedNarrow } from '../features/shell/utils/menu-width';
import { DashboardSkeleton } from '../features/reports/components/dashboard-skeleton';

const LABEL = 'Đang tải trang quản trị';

export const LoadingPage = () => (
  <main className="flex min-h-screen items-center justify-center bg-cream text-ink dark:bg-boxdark-2 dark:text-bodydark1">
    <title>Model Universe</title>
    <Spinner label={LABEL} />
  </main>
);

/** The frame before anybody knows who is here: the dark menu and the bar, without a word that may not hold. */
export const LoadingWorkspace = () => {
  const { pathname } = useLocation();
  return (
    <div className="relative flex min-h-screen bg-mist lg:bg-mist-bright lg:p-3 lg:before:absolute lg:before:inset-3 lg:before:rounded-[38px] lg:before:bg-mist dark:lg:bg-night">
      <title>Model Universe</title>
      <div
        aria-hidden="true"
        // An answer that comes at once shows no placeholder, only the sheet on which everything then arrives.
        className={`relative my-3 animate-appear [animation-delay:280ms] ml-3 hidden shrink-0 space-y-5 rounded-mist bg-night p-4 lg:block ${isMenuSavedNarrow() ? 'w-[72px]' : 'w-62'}`}
      >
        <Skeleton tone="night" className="h-10 w-full rounded-[14px]" />
        {Array.from({ length: 9 }, (_, index) => (
          <Skeleton key={index} tone="night" shape="pill" className="h-4 w-4/5" />
        ))}
      </div>
      <main className="relative min-w-0 animate-appear [animation-delay:280ms] flex-1 px-4 py-5 sm:px-6">
        <p role="status" className="sr-only">
          {LABEL}
        </p>
        <div aria-hidden="true" className="mb-7 flex justify-end gap-3">
          <Skeleton tone="mist" shape="pill" className="h-9 w-56 max-w-full" />
          <Skeleton tone="mist" shape="circle" className="h-9 w-9" />
        </div>
        {pathname === '/dashboard' || pathname === '/' ? (
          <DashboardSkeleton />
        ) : (
          <div aria-hidden="true" className="space-y-4">
            <Skeleton tone="mist" shape="pill" className="h-8 w-64" />
            <Skeleton tone="mist" className="h-96 w-full rounded-mist" />
          </div>
        )}
      </main>
    </div>
  );
};
