import { Suspense } from 'react';
import StoreLayout from '@/components/Layouts/StoreLayout';
import { localizedPrivateMetadata } from '@/shared/seo';
import ResetPassword from '@/core/client/features/auth/pages/ResetPassword';

export const generateMetadata = localizedPrivateMetadata('Đặt lại mật khẩu', 'Reset password', {
  referrer: 'no-referrer',
});
export default function Page() {
  return (
    <StoreLayout>
      <Suspense>
        <ResetPassword />
      </Suspense>
    </StoreLayout>
  );
}
