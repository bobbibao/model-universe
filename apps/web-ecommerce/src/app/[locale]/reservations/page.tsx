import { Suspense } from 'react';
import StoreLayout from '@/components/Layouts/StoreLayout';
import ReservationWorkspace from '@/core/client/features/reservations/ReservationWorkspace';
import { localizedPrivateMetadata } from '@/shared/seo';

export const generateMetadata = localizedPrivateMetadata('Giữ hàng của tôi', 'My holds');

export default function ReservationsPage() {
  return (
    <StoreLayout>
      <Suspense>
        <ReservationWorkspace />
      </Suspense>
    </StoreLayout>
  );
}
