import { Metadata } from 'next';
import CustomerDetail from '@/core/client/features/customer-management/pages/CustomerDetail';

export const metadata: Metadata = {
  title: 'Chi tiết khách hàng - Quản trị Model Universe',
};

const CustomerDetailPage = () => <CustomerDetail />;

export default CustomerDetailPage;
