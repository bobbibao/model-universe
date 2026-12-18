import { Suspense } from 'react';
import StoreLayout from '@/components/Layouts/StoreLayout';
import { localizedPrivateMetadata } from '@/shared/seo';
import ForgotPassword from '@/core/client/features/auth/pages/ForgotPassword';

export const generateMetadata = localizedPrivateMetadata('Quên mật khẩu', 'Forgot password', {
  referrer: 'no-referrer',
});
export default function Page() {
  return (
    <StoreLayout>
      <Suspense>
        <ForgotPassword />
      </Suspense>
    </StoreLayout>
  );
}
