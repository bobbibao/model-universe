import type { SavedAddress } from '@/features/account/islands/address-form.island';
import type { IBagItem } from '@/features/bag/bag';
import type { AnswerOf, PostAnswerOf } from '@/lib/api-answer';
import type { MeetingSlot } from '@mu/domain';

export type CartQuote = PostAnswerOf<'/api/v1/cart/quote'>;
export type CartLineView = CartQuote['lines'][number];
export type VoucherOption = PostAnswerOf<'/api/v1/vouchers/evaluate'>['options'][number];
export type CheckoutSession = AnswerOf<'/api/v1/checkout/sessions/{sessionId}'>;
export type Showroom = NonNullable<AnswerOf<'/api/v1/shipping/showroom'>['showroom']>;

export type DeliveryMethod = 'COURIER_COD' | 'DIRECT_MEETING';
export type PaymentPlan = CheckoutSession['paymentPlan'];

export interface IVisit {
  readonly name: string;
  readonly phone: string;
  readonly date: string;
  readonly slot: MeetingSlot | '';
}

export interface IWish {
  readonly items: readonly IBagItem[];
  readonly method: DeliveryMethod;
  readonly address: SavedAddress | undefined;
  readonly visit: IVisit;
  readonly message: string;
  readonly plan: PaymentPlan;
  readonly couponCode: string | null;
  readonly freeshipCode: string | null;
}

/**
 * What the customer sees as the total and confirms. The server answers the goods and the fee apart, so this is the one
 * sum of the page; an order that costs anything else is refused.
 */
export const shownTotalVnd = (
  { totalVnd, shippingDiscountVnd }: Pick<CartQuote, 'totalVnd' | 'shippingDiscountVnd'>,
  shippingFeeVnd: number,
): number => totalVnd + shippingFeeVnd - shippingDiscountVnd;

const shippingOf = ({ method, address, visit, message }: IWish) => {
  if (method === 'DIRECT_MEETING')
    return { recipientName: visit.name.trim(), phone: visit.phone.trim(), address: '', city: '', note: message };
  return address && { ...address.shipping, note: [message, address.shipping.note].find(Boolean) ?? null };
};

/** The order as the server takes it; `null` while something is missing. */
export const orderOf = (wish: IWish, expectedTotalVnd: number) => {
  const { items, method, address, visit, plan, couponCode, freeshipCode } = wish;
  const shipping = shippingOf(wish);
  if (!shipping || items.length === 0) return null;
  const isMeeting = method === 'DIRECT_MEETING';
  if (isMeeting && !visit.slot) return null;
  return {
    items: [...items],
    couponCode,
    freeshipCode: isMeeting ? null : freeshipCode,
    shipping,
    // Without the lists of a carrier the shop arranges the delivery by hand.
    fulfillmentMethod: isMeeting || address?.delivery ? method : null,
    deliveryAddress: isMeeting ? null : (address?.delivery ?? null),
    meeting: visit.slot && isMeeting ? { date: visit.date, slot: visit.slot } : null,
    paymentPlan: plan,
    expectedTotalVnd,
  };
};

export type CheckoutOrder = NonNullable<ReturnType<typeof orderOf>>;
