import { MEMBER_TIERS, type MeetingSlot, memberPriceVnd } from '@mu/domain';
import type { IAddressDraft } from '@mu/ui';
import type { IBagItem } from '@/features/bag/utils/bag';
import { toDelivery } from '@/features/delivery/utils/areas';
import type { AnswerOf, PostAnswerOf } from '@/lib/api/api-answer';

export type CartQuote = PostAnswerOf<'/api/v1/cart/quote'>;
export type CartLineView = CartQuote['lines'][number];
export type DeliveryOffer = PostAnswerOf<'/api/v1/cart/delivery'>;
export type VoucherOption = PostAnswerOf<'/api/v1/vouchers/evaluate'>['options'][number];
export type VoucherKind = VoucherOption['benefitType'];
export type CheckoutSession = AnswerOf<'/api/v1/checkout/sessions/{sessionId}'>;
export type Showroom = NonNullable<AnswerOf<'/api/v1/shipping/showroom'>['showroom']>;

export const DELIVERY_METHODS = ['COURIER_COD', 'DIRECT_MEETING'] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];
export type PaymentPlan = CheckoutSession['paymentPlan'];

export interface IContact {
  readonly recipientName: string;
  readonly phone: string;
}

export interface IVisit {
  /** `2026-12-28`, empty until the first open day is known. */
  readonly date: string;
  readonly slot: MeetingSlot;
}

/** What the customer fills in; it survives a reload of the page. */
export interface ICheckoutDraft {
  readonly contact: IContact;
  readonly note: string;
  readonly address: IAddressDraft;
  readonly method: DeliveryMethod;
  readonly visit: IVisit;
  readonly plan: PaymentPlan;
}

/**
 * What the customer sees as the total and confirms. The server answers the goods and the fee apart, so this is the one
 * sum of the page; an order that costs anything else is refused.
 */
export const shownTotalVnd = (
  { totalVnd, shippingDiscountVnd }: Pick<CartQuote, 'totalVnd' | 'shippingDiscountVnd'>,
  shippingFeeVnd: number,
): number => totalVnd + shippingFeeVnd - shippingDiscountVnd;

/** The code every member has: 10% off the goods of the shop. */
export const isMemberCode = (code: string | null): boolean => /^(M\d{4}|MEMBER)-\d+$/.test(code ?? '');

export const tierOfBenefit = (benefitCode: string) =>
  MEMBER_TIERS.find(({ benefit }) => benefit?.code === benefitCode)?.name ?? 'MEMBER';

type LineProduct = NonNullable<CartLineView['product']>;

/** Goods of the shop outside a sale have a member price. */
export const hasMemberPrice = ({ partnerId, discountPercent, salePriceVnd, listPriceVnd }: LineProduct): boolean =>
  partnerId === null && !(discountPercent > 0 && salePriceVnd < listPriceVnd);

/** What the member code would take off these lines. */
export const memberSavingVnd = (lines: readonly CartLineView[]): number =>
  lines.reduce(
    (sum, { product, status, quantity }) =>
      status === 'OK' && product && hasMemberPrice(product)
        ? sum + (product.listPriceVnd - memberPriceVnd(product.listPriceVnd)) * quantity
        : sum,
    0,
  );

interface IOrderCodes {
  readonly couponCode: string | null;
  readonly freeshipCode: string | null;
}

/** The order as the server takes it; `null` while the address is not complete. */
export const orderOf = (
  { contact, note, address, method, visit, plan }: ICheckoutDraft,
  items: readonly IBagItem[],
  { couponCode, freeshipCode }: IOrderCodes,
  expectedTotalVnd: number,
) => {
  const recipient = { recipientName: contact.recipientName.trim(), phone: contact.phone.trim(), note: note.trim() };
  const order = { items: [...items], couponCode, paymentPlan: plan, expectedTotalVnd, fulfillmentMethod: method };
  if (method === 'DIRECT_MEETING')
    return {
      ...{ ...order, freeshipCode: null, deliveryAddress: null, meeting: visit },
      shipping: { ...recipient, address: '', city: '' },
    };
  const delivery = toDelivery(address);
  if (!delivery) return null;
  const { street, communeName: ward, districtName: district, provinceName: city } = delivery;
  return {
    ...{ ...order, freeshipCode, deliveryAddress: delivery, meeting: null },
    shipping: { ...recipient, address: street, ward, district, city },
  };
};

export type CheckoutOrder = NonNullable<ReturnType<typeof orderOf>>;
