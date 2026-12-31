import { Spinner } from '@mu/ui';

export const LoadingPage = () => (
  <main className="flex min-h-screen items-center justify-center bg-cream text-ink dark:bg-boxdark-2 dark:text-bodydark1">
    <title>Model Universe</title>
    <Spinner label="Đang tải trang quản trị" />
  </main>
);
