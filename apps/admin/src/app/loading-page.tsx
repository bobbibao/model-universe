import { Spinner } from '@mu/ui';

export const LoadingPage = () => (
  <main className="flex min-h-screen items-center justify-center bg-navy-950 text-white">
    <title>Model Universe</title>
    <Spinner label="Đang tải trang quản trị" />
  </main>
);
