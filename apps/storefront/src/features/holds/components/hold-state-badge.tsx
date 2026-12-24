'use client';

import { StatusBadge, type StatusKey } from '@mu/ui';
import { useTranslations } from 'next-intl';
import type { HoldSummary } from '../hold';

const LOOK: Readonly<Record<HoldSummary['status'], StatusKey>> = {
  awaiting_payment: 'awaiting_payment',
  holding: 'active',
  fully_paid: 'paid',
  PAID_IN_FULL: 'paid',
  delivery_requested: 'confirmed',
  fulfilling: 'shipping',
  completed: 'delivered',
  expired: 'returned',
  cancelled: 'cancelled',
  cancel_requested: 'warning',
};

export const HoldStateBadge = ({ status }: Pick<HoldSummary, 'status'>) => {
  const t = useTranslations('holds');
  return <StatusBadge status={LOOK[status]} label={t(`statuses.${status}`)} />;
};
