import { Suspense } from 'react';
import StoreLayout from '@/components/Layouts/StoreLayout';
import SignIn from '@/core/client/features/auth/pages/SignIn';
import { localizedPrivateMetadata } from '@/shared/seo';

export const generateMetadata = localizedPrivateMetadata('Đăng nhập', 'Sign in');

const SignInPage = () => {
  return (
    <StoreLayout>
      <Suspense>
        <SignIn />
      </Suspense>
    </StoreLayout>
  );
};

export default SignInPage;
