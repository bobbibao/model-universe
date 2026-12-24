'use client';

import { StatusBadge, type StatusKey } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type Order, type OrderState, stateOf } from '../order';

const LOOK: Readonly<Record<OrderState, StatusKey>> = {
  toPay: 'awaiting_payment',
  preparing: 'processing',
  awaitingHandover: 'confirmed',
  cancelRequested: 'warning',
  shipping: 'shipping',
  delivered: 'delivered',
  cancelled: 'cancelled',
};

export const OrderStateBadge = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('orders');
  const state = stateOf(order);
  return <StatusBadge status={LOOK[state]} label={t(`states.${state}`)} />;
};
