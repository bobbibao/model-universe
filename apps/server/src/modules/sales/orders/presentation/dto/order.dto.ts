import { z } from 'zod';
import { idSchema } from '#platform/http/request.schema.js';
import { CUSTOMER_CANCEL_REASONS, STAFF_CANCEL_REASONS } from '../../domain/cancellation.policy.js';

/** Which reasons and notes are allowed is a rule of the order: it answers `CANCEL_REASON_REQUIRED`. */
const reason = z.string().trim().max(40).default('');
const note = z.string().trim().max(5000).default('');

export const cancelOrderSchema = z.object({ reason, note });
export type CancelOrderDto = z.output<typeof cancelOrderSchema>;

export const changeStatusSchema = z.discriminatedUnion('status', [
  z.object({ status: z.enum(['SHIPPED', 'DELIVERED']) }),
  z.object({ status: z.literal('CANCELLED'), reason, note }),
]);
export type ChangeStatusDto = z.output<typeof changeStatusSchema>;

export const rejectCancellationSchema = z.object({ note });
export type RejectCancellationDto = z.output<typeof rejectCancellationSchema>;

export const confirmOrdersSchema = z.object({ orderIds: z.array(idSchema).min(1).max(100) });
export type ConfirmOrdersDto = z.output<typeof confirmOrdersSchema>;

export const confirmedOrdersResponseSchema = z.object({
  confirmed: z.array(z.int()),
  refused: z.array(z.object({ id: z.int(), reason: z.string() })),
});

const isoTime = z.iso.datetime();
const json = z.record(z.string(), z.unknown()).nullable();
const text = z.string().nullable();
const cancelRequest = z.object({
  reason: z.enum(CUSTOMER_CANCEL_REASONS),
  note: text,
  requestedAt: isoTime,
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
  decidedAt: isoTime.nullable(),
  decisionNote: text,
});

export const orderResponseSchema = z.object({
  id: z.int(),
  userId: z.int().nullable(),
  status: z.enum(['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']),
  salesChannel: z.enum(['WEBSITE', 'COUNTER', 'ASSISTED']),
  directSale: z
    .object({ fulfillment: z.enum(['HANDOVER', 'DELIVERY']), payment: z.enum(['CASH', 'BANK_TRANSFER', 'UNPAID']) })
    .nullable(),
  items: z.array(
    z.object({
      id: z.int(),
      productId: z.int(),
      productName: z.string(),
      imageUrl: z.string(),
      quantity: z.int(),
      unitPriceVnd: z.int(),
      modelSnapshot: json,
    }),
  ),
  subtotalVnd: z.int(),
  discountVnd: z.int(),
  shippingFeeVnd: z.int(),
  shippingDiscountVnd: z.int(),
  totalVnd: z.int(),
  estimatedShippingFeeVnd: z.int(),
  shippingFeePayer: text,
  couponCode: text,
  freeshipCode: text,
  benefitSnapshot: json,
  paymentStatus: z.enum(['PENDING', 'PAID']),
  paymentPlan: z.enum(['deposit', 'full']).nullable(),
  paymentSource: text,
  paymentDueAt: isoTime.nullable(),
  prepaidVnd: z.int(),
  upfrontDueVnd: z.int(),
  requiresCollectionConfirmation: z.boolean(),
  fulfillmentMethod: z.enum(['COURIER_COD', 'DIRECT_MEETING']).nullable(),
  meeting: json,
  handoverCode: text,
  recipientName: z.string(),
  phone: z.string(),
  address: z.string(),
  ward: text,
  district: text,
  city: z.string(),
  provinceCode: text,
  districtCode: text,
  communeCode: text,
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  note: text,
  confirmedAt: isoTime.nullable(),
  deliveredAt: isoTime.nullable(),
  cancelReason: z
    .enum([...new Set([...CUSTOMER_CANCEL_REASONS, ...STAFF_CANCEL_REASONS, 'payment_timeout'])])
    .nullable(),
  cancelNote: text,
  cancelledBy: z.enum(['customer', 'staff', 'system']).nullable(),
  cancelledAt: isoTime.nullable(),
  cancelRequest: cancelRequest.nullable(),
  cancellationFeeVnd: z.int(),
  createdAt: isoTime,
  updatedAt: isoTime,
});

export const adminOrderResponseSchema = orderResponseSchema.extend({
  createdByUserId: z.int().nullable(),
  confirmedByUserId: z.int().nullable(),
  shippingQuote: json,
  cancelRequest: cancelRequest.extend({ decidedByUserId: z.int().nullable() }).nullable(),
});
