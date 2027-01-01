import type { IProgressStep } from '../../../components/display/progress';
import type { Order } from './order';
import { visitOf } from './visit';

/** The way of an order from the customer's click to the goods in their hands. */
export const orderStepsOf = (order: Order): readonly IProgressStep[] => {
  const { status, createdAt, confirmedAt, deliveredAt, cancelledAt, directSale } = order;
  const placed: IProgressStep = { label: 'Đặt hàng', isDone: true, at: createdAt };
  const accepted: IProgressStep = { label: 'Xác nhận', isDone: confirmedAt !== null, at: confirmedAt };
  const isDelivered = status === 'DELIVERED';
  if (status === 'CANCELLED')
    return [
      placed,
      ...(confirmedAt ? [accepted] : []),
      { label: 'Đã hủy', isDone: true, at: cancelledAt, isEnd: true },
    ];
  const visit = visitOf(order);
  if (visit)
    return [
      placed,
      accepted,
      { label: 'Hẹn khách', isDone: Boolean(visit.confirmedAt), at: visit.confirmedAt },
      { label: 'Bàn giao', isDone: isDelivered, at: deliveredAt },
    ];
  // Sold and handed over at the counter in one go.
  if (directSale?.fulfillment === 'HANDOVER')
    return [placed, { label: 'Bàn giao', isDone: isDelivered, at: deliveredAt }];
  return [
    placed,
    accepted,
    {
      ...{ label: 'Giao hàng', isDone: status === 'SHIPPED' || isDelivered, at: null },
      ...(status === 'SHIPPED' && { note: 'Đang trên đường' }),
    },
    { label: 'Khách nhận', isDone: isDelivered, at: deliveredAt },
  ];
};
