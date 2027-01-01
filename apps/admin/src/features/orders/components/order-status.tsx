import { StatusBadge, type StatusKey } from '@mu/ui';
import { hasOpenCancelRequest, isConfirmable, type Order, type OrderStatus, STATUS_LABELS } from '../utils/order';

const LOOK: Readonly<Record<OrderStatus, StatusKey>> = {
  PROCESSING: 'processing',
  SHIPPED: 'shipping',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

type ShownOrder = Pick<Order, 'status' | 'confirmedAt' | 'prepaidVnd' | 'upfrontDueVnd' | 'cancelRequest'>;

/** The state of an order, with what waits for the shop. */
export const OrderStateBadge = ({ order }: { readonly order: ShownOrder }) => (
  <span className="inline-flex flex-wrap items-center gap-1.5">
    <StatusBadge status={LOOK[order.status]} label={STATUS_LABELS[order.status]} />
    {isConfirmable(order) ? <StatusBadge status="warning" label="Chờ xác nhận" /> : null}
    {hasOpenCancelRequest(order) ? <StatusBadge status="danger" label="Khách yêu cầu hủy" /> : null}
  </span>
);
