import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { IOrderView, Order } from './order';

/** Adds what the answer of an order leaves out: its waybills, and its returns, which only an order that is over has. */
export const toOrderView = async (order: Order): Promise<IOrderView> => {
  const params = { path: { orderId: order.id } };
  const [shipments, returns] = await Promise.all([
    order.fulfillmentMethod === 'COURIER_COD'
      ? answerOf(visitorApi().GET('/api/v1/orders/{orderId}/shipments', { params }))
      : [],
    order.status === 'DELIVERED' || order.status === 'CANCELLED'
      ? answerOf(visitorApi().GET('/api/v1/returns/orders/{orderId}', { params })).then((answer) => answer.returns)
      : [],
  ]);
  return { ...order, shipments, returns };
};

/** One order of the signed-in customer. */
export const readOrder = async (orderId: number): Promise<IOrderView> =>
  toOrderView(await answerOf(visitorApi().GET('/api/v1/orders/{orderId}', { params: { path: { orderId } } })));
