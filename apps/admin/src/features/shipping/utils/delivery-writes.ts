import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api-answer';
import { shopApi } from '../../../lib/shop-api';

type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;
type Booking = BodyOf<'OrderShipmentController_book_v1'>;
export type MeasuredPackage = NonNullable<Booking['package']>;
export type LabelSize = NonNullable<BodyOf<'PrintCenterController_print_v1'>['size']>;

const at = (orderId: number) => ({ path: { orderId } });

export const bookWaybill = async (orderId: number, body: Booking): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/shipments', { params: at(orderId), body }));
};

export const quoteParcel = async (orderId: number, body: BodyOf<'OrderShipmentController_quote_v1'>) =>
  bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/shipments/quote', { params: at(orderId), body }));

export const planAgain = async (orderId: number, body: BodyOf<'OrderShipmentController_replan_v1'>): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/package-plan', { params: at(orderId), body }));
};

export const refreshTracking = async (orderId: number): Promise<void> => {
  bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/shipments/refresh', { params: at(orderId) }));
};

export const cancelWaybill = async (orderId: number, shipmentId: number, reason: string): Promise<void> => {
  const path = '/api/v1/admin/orders/{orderId}/shipments/{shipmentId}/cancel';
  bodyOf(await shopApi.POST(path, { params: { path: { orderId, shipmentId } }, body: { reason } }));
};

export const correctWaybill = async (
  orderId: number,
  shipmentId: number,
  body: BodyOf<'OrderShipmentController_correct_v1'>,
): Promise<void> => {
  const path = '/api/v1/admin/orders/{orderId}/shipments/{shipmentId}/status';
  bodyOf(await shopApi.POST(path, { params: { path: { orderId, shipmentId } }, body }));
};

export const printLabels = async (shipmentIds: number[], size: LabelSize) =>
  bodyOf(await shopApi.POST('/api/v1/admin/shipping/print-batches', { body: { shipmentIds, size } }));

/** Where the browser reads the files of a batch. */
export const labelsPath = (batchId: number, { download = false }: { readonly download?: boolean } = {}): string =>
  `/api/v1/admin/shipping/print-batches/${batchId}/labels.pdf${download ? '?download=1' : ''}`;
export const listPath = (batchId: number): string => `/api/v1/admin/shipping/print-batches/${batchId}/orders.csv`;

/** Where the carriers print their own labels; `null` without a real waybill. */
export const carrierLabelsOf = async (batchId: number): Promise<string | null> => {
  const path = '/api/v1/admin/shipping/print-batches/{batchId}/carrier-labels';
  return bodyOf(await shopApi.GET(path, { params: { path: { batchId } } })).url;
};
export const carrierLabelOf = async (shipmentId: number): Promise<string | null> => {
  const path = '/api/v1/admin/shipping/shipments/{shipmentId}/carrier-label';
  return bodyOf(await shopApi.GET(path, { params: { path: { shipmentId } } })).url;
};
