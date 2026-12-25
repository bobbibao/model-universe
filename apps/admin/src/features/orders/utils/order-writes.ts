import type { operations } from '@mu/api-client';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;
type RequestKey = Readonly<{ 'idempotency-key': string }>;
type StatusChange = BodyOf<'AdminOrderController_changeStatus_v1'>;
export type MoneyRecord = BodyOf<'AdminOrderPaymentController_recordCollection_v1'>;

const at = (orderId: number) => ({ path: { orderId } });

export const confirmOrders = async (orderIds: number[]) =>
  bodyOf(await shopApi.POST('/api/v1/admin/orders/confirm', { body: { orderIds } }));

export const changeStatus = async (orderId: number, body: StatusChange): Promise<void> => {
  bodyOf(await shopApi.PUT('/api/v1/admin/orders/{orderId}/status', { params: at(orderId), body }));
};

export const rejectCancelRequest = async (orderId: number, note: string): Promise<void> => {
  const path = '/api/v1/admin/orders/{orderId}/cancel-request/reject';
  bodyOf(await shopApi.POST(path, { params: at(orderId), body: { note } }));
};

export const recordPrepayment = async (
  orderId: number,
  body: BodyOf<'AdminOrderPaymentController_recordPrepayment_v1'>,
  headers: RequestKey,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/prepayments', { params: at(orderId), body, headers }));
};

export const recordCollection = async (orderId: number, body: MoneyRecord, headers: RequestKey): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/collection', { params: at(orderId), body, headers }));
};

export const askPaymentProvider = async (orderId: number) =>
  bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/payment/reconcile', { params: at(orderId) }));

export const confirmVisit = async (
  orderId: number,
  body: BodyOf<'OrderMeetingController_confirm_v1'>,
): Promise<void> => {
  assertDone(await shopApi.POST('/api/v1/admin/orders/{orderId}/meeting/confirm', { params: at(orderId), body }));
};

export const reportMissedVisit = async (orderId: number, reason: string): Promise<void> => {
  const path = '/api/v1/admin/orders/{orderId}/meeting/not-held';
  assertDone(await shopApi.POST(path, { params: at(orderId), body: { reason } }));
};

export const handOver = async (orderId: number, body: BodyOf<'OrderMeetingController_handOver_v1'>): Promise<void> => {
  assertDone(await shopApi.POST('/api/v1/admin/orders/{orderId}/handover', { params: at(orderId), body }));
};
