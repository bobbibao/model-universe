import StoreLayout from '@/components/Layouts/StoreLayout';
import PartnerInventory from '@/core/client/features/partner/PartnerInventory';
import { localizedPrivateMetadata } from '@/shared/seo';

export const generateMetadata = localizedPrivateMetadata('Kho hàng đối tác', 'Partner inventory');

export default function Page() {
  return (
    <StoreLayout>
      <PartnerInventory />
    </StoreLayout>
  );
}
