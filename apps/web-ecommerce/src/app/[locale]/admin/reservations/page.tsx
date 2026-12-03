import { Suspense } from 'react';
import ReservationWorkspace from '@/core/client/features/reservations/ReservationWorkspace';

export default function AdminReservationsPage() {
  return (
    <Suspense>
      <ReservationWorkspace admin />
    </Suspense>
  );
}
