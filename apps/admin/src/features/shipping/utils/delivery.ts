import type { operations } from '@mu/api-client';
import type { StatusKey } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

/** How an order is packed, its waybills and where the parcels are. */
export type Delivery = operations['OrderShipmentController_get_v1']['responses'][200]['content']['application/json'];
export type Waybill = Delivery['shipments'][number];
export type StoredPlan = NonNullable<Delivery['plan']>;
export type PackagePlan = StoredPlan['plan'];
export type Parcel = PackagePlan['parcels'][number];
export type WaybillStatus = Waybill['status'];

export const loadDelivery = async (orderId: number): Promise<Delivery> =>
  bodyOf(await shopApi.GET('/api/v1/admin/orders/{orderId}/shipments', { params: { path: { orderId } } }));

export const WAYBILL_STATUSES: Readonly<
  Record<WaybillStatus, { readonly label: string; readonly look: StatusKey; readonly next: readonly NextStatus[] }>
> = {
  CREATED: { label: 'Đang tạo vận đơn', look: 'warning', next: ['AWAITING_PICKUP', 'PICKED_UP'] },
  AWAITING_PICKUP: { label: 'Chờ lấy hàng', look: 'processing', next: ['PICKED_UP'] },
  PICKED_UP: {
    label: 'Đã lấy hàng',
    look: 'shipping',
    next: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNING', 'EXCEPTION'],
  },
  IN_TRANSIT: {
    label: 'Đang vận chuyển',
    look: 'shipping',
    next: ['OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNING', 'EXCEPTION'],
  },
  OUT_FOR_DELIVERY: {
    label: 'Đang giao tới khách',
    look: 'shipping',
    next: ['DELIVERED', 'DELIVERY_FAILED', 'IN_TRANSIT', 'RETURNING', 'EXCEPTION'],
  },
  DELIVERED: { label: 'Giao thành công', look: 'delivered', next: [] },
  DELIVERY_FAILED: {
    label: 'Giao thất bại',
    look: 'danger',
    next: ['OUT_FOR_DELIVERY', 'IN_TRANSIT', 'RETURNING', 'DELIVERED', 'EXCEPTION'],
  },
  RETURNING: { label: 'Đang hoàn hàng', look: 'warning', next: ['RETURNED', 'EXCEPTION'] },
  RETURNED: { label: 'Đã hoàn hàng', look: 'returned', next: [] },
  EXCEPTION: { label: 'Sự cố vận chuyển', look: 'danger', next: ['RETURNING', 'RETURNED', 'DELIVERED'] },
  CANCELLED: { label: 'Đã hủy vận đơn', look: 'cancelled', next: [] },
};
export type NextStatus = Exclude<WaybillStatus, 'CREATED' | 'CANCELLED'>;

/** The parcel can still be printed for, or its waybill cancelled. */
export const isAtShop = ({ status }: Pick<Waybill, 'status'>): boolean =>
  status === 'CREATED' || status === 'AWAITING_PICKUP';

/** The waybill a parcel travels with; a cancelled or returned one leaves it free for another. */
export const waybillOf = ({ shipments }: Delivery, parcelIndex: number): Waybill | undefined =>
  shipments.find(
    (shipment) => shipment.parcelIndex === parcelIndex && !['CANCELLED', 'RETURNED'].includes(shipment.status),
  );

/**
 * The parcels nobody has booked a carrier for, by their number. An order without a plan is one parcel. Once a parcel
 * left, only those can follow that never had a waybill or whose waybill was cancelled.
 */
export const parcelsToBook = (delivery: Delivery, isOnItsWay = false): readonly number[] => {
  const planned = delivery.plan?.plan.parcels.map(({ index }) => index) ?? [1];
  if (!isOnItsWay) return planned.filter((index) => !waybillOf(delivery, index));
  const sent = new Set(
    delivery.shipments.filter(({ status }) => status !== 'CANCELLED').map(({ parcelIndex }) => parcelIndex),
  );
  return sent.size === 0 ? [] : planned.filter((index) => !sent.has(index));
};

/**
 * What one booking is, for its request key: the server takes a key it knows as handled, also when that waybill was
 * cancelled since, so a cancelled waybill makes the next booking another one.
 */
export const bookingOf = ({ shipments }: Delivery, orderId: number, parcelIndex: number): object => {
  const cancelled = shipments.filter((bill) => bill.parcelIndex === parcelIndex && bill.status === 'CANCELLED');
  return { orderId, parcelIndex, lastCancelledId: Math.max(0, ...cancelled.map(({ id }) => id)) };
};

export const kg = (gram: number): string => `${(gram / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg`;
