import StoreLayout from '@/components/Layouts/StoreLayout';
import SignUp from '@/core/client/features/auth/pages/SignUp';
import { localizedPrivateMetadata } from '@/shared/seo';

export const generateMetadata = localizedPrivateMetadata('Đăng ký', 'Sign up');

const SignUpPage = () => {
  return (
    <StoreLayout>
      <SignUp />
    </StoreLayout>
  );
};

export default SignUpPage;
