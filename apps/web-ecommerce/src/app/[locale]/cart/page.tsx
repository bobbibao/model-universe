import StoreLayout from '@/components/Layouts/StoreLayout';
import Cart from '@/core/client/features/cart/pages/Cart';
import { localizedPrivateMetadata } from '@/shared/seo';

export const generateMetadata = localizedPrivateMetadata('Giỏ hàng', 'Bag');

const CartPage = () => {
  return (
    <StoreLayout>
      <Cart />
    </StoreLayout>
  );
};

export default CartPage;
