import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import type { IPackagePlan, IParcel } from '../packing/package-plan.js';

/** What shipping looks at in an order. */
export interface IShippableOrder {
  readonly status: string;
  readonly fulfillmentMethod: string | null;
  readonly cancelRequest: { readonly status: string } | null;
  readonly prepaidVnd: number;
  readonly upfrontDueVnd: number;
}

/**
 * Why the order gets no waybill now; `null` when it may leave. Nothing about who confirmed it. `isLeftBehind`: the other
 * parcels of the order are on their way, and this one still has to follow them.
 */
export const shippingRefusal = (order: IShippableOrder, isLeftBehind = false): ConflictError | null => {
  if (order.fulfillmentMethod !== 'COURIER_COD')
    return new ConflictError('Only an order for a courier gets a waybill.', { reason: 'NOT_FOR_COURIER' });
  // No parcel leaves for an order the customer wants to cancel.
  if (order.cancelRequest?.status === 'PENDING')
    return new ConflictError('The customer asked to cancel this order: answer the request first.', {
      reason: 'CANCEL_REQUEST_PENDING',
    });
  const isOpen = order.status === 'PROCESSING' || (order.status === 'SHIPPED' && isLeftBehind);
  if (!isOpen || order.prepaidVnd <= 0 || order.prepaidVnd < order.upfrontDueVnd)
    return new ConflictError('The order ships after its upfront payment is verified.', {
      reason: 'PREPAYMENT_REQUIRED',
    });
  return null;
};

/** The goods after discounts, without the delivery the customer pays. */
export const goodsValueVnd = (order: {
  readonly totalVnd: number;
  readonly shippingFeeVnd: number;
  readonly shippingDiscountVnd: number;
}): number => Math.max(0, order.totalVnd - order.shippingFeeVnd + order.shippingDiscountVnd);

/** Carriers bill the larger of the real and the volumetric weight; most of them take 5,000 cm³ for a kg. */
export const billedWeightGram = (box: {
  readonly weightGram: number;
  readonly lengthCm: number;
  readonly widthCm: number;
  readonly heightCm: number;
}): number => Math.max(box.weightGram, Math.ceil((box.lengthCm * box.widthCm * box.heightCm) / 5));

/** The planned parcel. An order without a plan is one parcel, `null`, which staff have to measure. */
export const requireParcel = (
  plan: Pick<IPackagePlan, 'parcels'> | null,
  parcelIndex: number,
  isMeasured: boolean,
): IParcel | null => {
  const parcel = plan?.parcels.find(({ index }) => index === parcelIndex) ?? null;
  if (plan ? !parcel : parcelIndex !== 1)
    throw new InvalidRequestError('This order has no such parcel.', { reason: 'PARCEL_UNKNOWN' });
  if (!parcel && !isMeasured)
    throw new ConflictError('Measure the package: this order has no packing plan.', { reason: 'PACKAGE_REQUIRED' });
  return parcel;
};
