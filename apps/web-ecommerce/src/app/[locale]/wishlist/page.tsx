import StoreLayout from '@/components/Layouts/StoreLayout';
import Wishlist from '@/core/client/features/account/pages/Wishlist';
import { localizedPrivateMetadata } from '@/shared/seo';

export const generateMetadata = localizedPrivateMetadata('Danh sách yêu thích', 'Saved models');

const WishlistPage = () => {
  return (
    <StoreLayout>
      <Wishlist />
    </StoreLayout>
  );
};

export default WishlistPage;
