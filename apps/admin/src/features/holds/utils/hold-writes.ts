import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;
type RequestKey = Readonly<{ 'idempotency-key': string }>;

const at = (reservationId: number) => ({ path: { reservationId } });

export const recordTransfer = async (
  id: number,
  body: BodyOf<'AdminReservationController_recordPayment_v1'>,
  headers: RequestKey,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/reservations/{reservationId}/payments', { params: at(id), body, headers }));
};

export const recordReversal = async (
  id: number,
  body: BodyOf<'AdminReservationController_reversePayment_v1'>,
  headers: RequestKey,
): Promise<void> => {
  const path = '/api/v1/admin/reservations/{reservationId}/payment-reversals';
  bodyOf(await shopApi.POST(path, { params: at(id), body, headers }));
};

export const confirmDelivery = async (id: number): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/reservations/{reservationId}/confirm-delivery', { params: at(id) }));
};

export const extendHold = async (
  id: number,
  body: BodyOf<'AdminReservationController_extend_v1'>,
  headers: RequestKey,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/reservations/{reservationId}/extend', { params: at(id), body, headers }));
};

export const cancelHold = async (id: number, reason: string): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/reservations/{reservationId}/cancel', { params: at(id), body: { reason } }));
};

export const disputeHold = async (id: number, reason: string): Promise<void> => {
  bodyOf(
    await shopApi.POST('/api/v1/admin/reservations/{reservationId}/dispute', { params: at(id), body: { reason } }),
  );
};

export const resolveDispute = async (
  id: number,
  body: BodyOf<'AdminReservationController_resolveDispute_v1'>,
): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/reservations/{reservationId}/dispute/resolve', { params: at(id), body }));
};
