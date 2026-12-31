import type { IRecipient } from '@mu/domain';
import type { IOrder } from './order.entity.js';

/** Where the visit came from, kept to measure campaigns. */
interface IAttribution {
  readonly utmSource: string | null;
  readonly utmMedium: string | null;
  readonly utmCampaign: string | null;
  readonly utmContent: string | null;
  readonly utmTerm: string | null;
  readonly clickId: string | null;
  readonly clickIdType: string | null;
  readonly landingPath: string | null;
}

type OrderAmounts = Pick<
  IOrder,
  'subtotalVnd' | 'discountVnd' | 'shippingFeeVnd' | 'shippingDiscountVnd' | 'totalVnd' | 'upfrontDueVnd'
>;

/** How the goods and the money change hands when staff sell at the counter or on the phone. */
export interface IDirectSale {
  readonly fulfillment: 'HANDOVER' | 'DELIVERY';
  readonly payment: 'CASH' | 'BANK_TRANSFER' | 'UNPAID';
}

/** A direct sale whose prices, stock and money were checked by the module that makes it. */
export interface INewSale extends IDirectSale, Pick<IOrder, 'totalVnd'> {
  readonly channel: 'COUNTER' | 'ASSISTED';
  /** `null` for somebody without an account. */
  readonly customerUserId: number | null;
  readonly staffUserId: number;
  readonly recipient: Pick<IRecipient, 'recipientName' | 'phone' | 'address' | 'city'>;
  readonly note: string | null;
  /** The same sale sent twice is one order. */
  readonly saleKey: string;
  readonly saleDigest: string;
  readonly lines: INewOrder['lines'];
}

/** An order of the website whose prices, stock and vouchers were checked by the module that places it. */
export interface INewOrder
  extends OrderAmounts, Pick<IOrder, 'couponCode' | 'freeshipCode' | 'fulfillmentMethod' | 'gifts'> {
  readonly customerUserId: number;
  readonly paymentPlan: 'deposit' | 'full';
  readonly paymentDueAt: Date | null;
  readonly benefitSnapshot: Readonly<Record<string, unknown>> | null;
  /** The carrier, the fee and the packing the customer saw. */
  readonly shippingQuote: object | null;
  /** The visit the customer asked for. */
  readonly meeting: object | null;
  readonly handoverCode: string | null;
  readonly recipient: IRecipient;
  readonly area: {
    readonly provinceCode: string;
    readonly districtCode: string;
    readonly communeCode: string;
    readonly latitude: number | null;
    readonly longitude: number | null;
  } | null;
  readonly note: string | null;
  /** The same request sent twice is one order: its key, and what it asked for. */
  readonly checkoutKey: string | null;
  readonly checkoutDigest: string | null;
  readonly attribution: IAttribution | null;
  /** Only then an ad platform may learn who bought. */
  readonly hasMarketingConsent: boolean;
  readonly lines: readonly Omit<IOrder['lines'][number], 'id'>[];
}
