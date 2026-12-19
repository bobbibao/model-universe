import StoreLayout from '@/components/Layouts/StoreLayout';
import OrderHistory from '@/core/client/features/account/pages/OrderHistory';
import { localizedPrivateMetadata } from '@/shared/seo';

export const generateMetadata = localizedPrivateMetadata('Lịch sử đơn hàng', 'Order history');

const OrderHistoryPage = () => {
  return (
    <StoreLayout>
      <OrderHistory />
    </StoreLayout>
  );
};

export default OrderHistoryPage;
