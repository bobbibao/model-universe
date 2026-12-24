import { PAYMENT_PLANS } from '@mu/domain';
import { z } from 'zod';
import { vndSchema } from '#platform/http/request.schema.js';
import { deliveryAddressSchema } from '../../../../customers/profile/index.js';
import { paymentLinkResponseSchema } from '../../../payments/index.js';
import type { ICheckoutRequest } from '../../domain/checkout-request.js';
import { MEETING_SLOTS } from '../../domain/meeting.policy.js';
import { cartItemsSchema, couponCodeSchema } from './cart.dto.js';

const MIN_ADDRESS_LENGTH = 4;
const MAX_NOTE_LENGTH = 500;
const text = z.string().trim().max(255);
const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullish()
    .transform((value) => (value === '' ? null : (value ?? null)));

export const placeOrderSchema = z
  .object({
    /** Made once for each order the customer confirms, so that sending it twice never makes two. */
    requestKey: z.string().regex(/^[A-Za-z0-9:_-]{8,128}$/),
    quoteId: z
      .string()
      .max(500)
      .nullish()
      .transform((id) => id ?? null),
    items: cartItemsSchema.min(1),
    couponCode: couponCodeSchema,
    freeshipCode: couponCodeSchema,
    shipping: z.object({
      recipientName: text.min(1),
      phone: z
        .string()
        .trim()
        .regex(/^\+?[0-9\s.-]{8,15}$/, 'Enter a valid phone number.'),
      /** Needed only when the shop arranges the delivery by hand. */
      address: text.default(''),
      ward: optionalText(255),
      district: optionalText(255),
      city: text.default(''),
      note: optionalText(MAX_NOTE_LENGTH),
    }),
    fulfillmentMethod: z.enum(['COURIER_COD', 'DIRECT_MEETING']).nullable().default(null),
    deliveryAddress: deliveryAddressSchema.nullable().default(null),
    meeting: z
      .object({ date: z.iso.date(), slot: z.enum(MEETING_SLOTS), note: optionalText(MAX_NOTE_LENGTH) })
      .nullable()
      .default(null),
    paymentPlan: z.enum(PAYMENT_PLANS),
    /** What the page showed as the deposit. */
    depositVnd: vndSchema.nullish().transform((amount) => amount ?? null),
    /** What the customer confirmed; the order is refused when it costs something else by now. */
    expectedTotalVnd: z.int().min(0),
  })
  .refine(({ fulfillmentMethod, deliveryAddress }) => fulfillmentMethod !== 'COURIER_COD' || deliveryAddress !== null, {
    path: ['deliveryAddress'],
    error: 'Choose the area of the carrier.',
  })
  .refine(({ fulfillmentMethod, meeting }) => fulfillmentMethod !== 'DIRECT_MEETING' || meeting !== null, {
    path: ['meeting'],
    error: 'Choose a date and time.',
  })
  .refine(
    ({ fulfillmentMethod, shipping }) =>
      fulfillmentMethod !== null || (shipping.address.length >= MIN_ADDRESS_LENGTH && shipping.city !== ''),
    { path: ['shipping', 'address'], error: 'Enter the address and the city.' },
  );
export type PlaceOrderDto = z.output<typeof placeOrderSchema>;

export const openCheckoutSchema = placeOrderSchema.safeExtend({ locale: z.enum(['vi', 'en']).default('vi') });
export type OpenCheckoutDto = z.output<typeof openCheckoutSchema>;

/** Only what makes two requests the same: the quote is checked once and may be older the second time. */
export const toCheckoutRequest = (dto: PlaceOrderDto): ICheckoutRequest => ({
  items: dto.items,
  couponCode: dto.couponCode,
  freeshipCode: dto.freeshipCode,
  shipping: dto.shipping,
  fulfillmentMethod: dto.fulfillmentMethod,
  deliveryAddress: dto.deliveryAddress,
  meeting: dto.meeting,
  paymentPlan: dto.paymentPlan,
  depositVnd: dto.depositVnd,
  expectedTotalVnd: dto.expectedTotalVnd,
});

export const placedOrderResponseSchema = z.object({ orderId: z.int() });

const vnd = z.int();
export const checkoutResponseSchema = z.object({
  id: z.int(),
  status: z.enum(['OPEN', 'PAID', 'COMPLETED', 'EXPIRED', 'CANCELLED', 'FAILED']),
  orderId: z.int().nullable(),
  subtotalVnd: vnd,
  discountVnd: vnd,
  shippingFeeVnd: vnd,
  shippingDiscountVnd: vnd,
  totalVnd: vnd,
  upfrontDueVnd: vnd,
  depositDueVnd: vnd,
  balanceVnd: vnd,
  paymentPlan: z.enum(PAYMENT_PLANS),
  expiresAt: z.iso.datetime(),
  serverTime: z.iso.datetime(),
  carrierName: z.string().nullable(),
  payment: paymentLinkResponseSchema.nullable(),
  /** A transfer that was too small: the shop gives it back, and the customer pays again. */
  underpaid: z.object({ expectedVnd: vnd, reference: z.string().nullable() }).nullable(),
});
export const checkoutsResponseSchema = z.array(checkoutResponseSchema);
