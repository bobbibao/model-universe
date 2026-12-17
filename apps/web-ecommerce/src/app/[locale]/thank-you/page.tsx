import { Suspense } from 'react';
import StoreLayout from '@/components/Layouts/StoreLayout';
import ThankYou from '@/core/client/features/cart/pages/ThankYou';
import { localizedPrivateMetadata } from '@/shared/seo';

export const generateMetadata = localizedPrivateMetadata('Đặt hàng thành công', 'Order placed');

const ThankYouPage = () => {
  return (
    <StoreLayout>
      <Suspense>
        <ThankYou />
      </Suspense>
    </StoreLayout>
  );
};

export default ThankYouPage;
