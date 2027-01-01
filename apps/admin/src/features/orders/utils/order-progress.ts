import type { Order } from './order';
import { visitOf } from './visit';

export interface IOrderStep {
  readonly label: string;
  readonly isDone: boolean;
  /** When it happened, or the time the shop agreed on; `null` when nobody wrote it down. */
  readonly at: string | null;
  readonly isEnd?: boolean;
  /** In place of a time nobody wrote down. */
  readonly note?: string;
}

const stepsOf = (order: Order): readonly IOrderStep[] => {
  const { status, createdAt, confirmedAt, deliveredAt, cancelledAt, directSale } = order;
  const placed: IOrderStep = { label: 'Đặt hàng', isDone: true, at: createdAt };
  const accepted: IOrderStep = { label: 'Xác nhận', isDone: confirmedAt !== null, at: confirmedAt };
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

/** The way of an order from the customer's click to the goods in their hands. What lies before a done step is done too. */
export const progressOf = (order: Order): readonly IOrderStep[] => {
  const steps = stepsOf(order);
  const lastDone = steps.findLastIndex(({ isDone }) => isDone);
  return steps.map((step, index) => ({ ...step, isDone: index <= lastDone }));
};
