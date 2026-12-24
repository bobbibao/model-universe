import type { IDeliveryAddress, IRecipient } from '@mu/domain';
import type { ICartItem } from './cart.js';
import type { IMeetingPlace, IMeetingWish } from './meeting.policy.js';
import type { IPaymentChoice } from './order-totals.js';

interface IShippingContact {
  readonly recipientName: string;
  readonly phone: string;
  /** These four come from the area of the carrier, or are the shop's own for a visit. */
  readonly address: string;
  readonly ward: string | null;
  readonly district: string | null;
  readonly city: string;
  readonly note: string | null;
}

/** What the customer wants to buy, as they confirmed it. */
export interface ICheckoutRequest extends IPaymentChoice {
  readonly items: readonly ICartItem[];
  readonly couponCode: string | null;
  readonly freeshipCode: string | null;
  readonly shipping: IShippingContact;
  /** `null`: the shop arranges the delivery by hand. */
  readonly fulfillmentMethod: 'COURIER_COD' | 'DIRECT_MEETING' | null;
  /** For a courier. */
  readonly deliveryAddress: IDeliveryAddress | null;
  /** For a visit to the shop. */
  readonly meeting: IMeetingWish | null;
}

/** How the goods reach the customer. */
export interface IDeliveryPlan {
  readonly recipient: IRecipient;
  /** With a courier: where the parcel goes, in the carrier's own names. */
  readonly area: IDeliveryAddress | null;
  /** For a visit: the shop. */
  readonly meetingPlace: IMeetingPlace | null;
}
