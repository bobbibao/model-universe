import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, pageQueryFields } from '#platform/http/request.schema.js';
import { ORDER_ATTENTIONS, ORDER_SORTS, ORDER_TABS } from '../../application/ports/order.reader.interface.js';
import { givenGiftsResponseSchema } from '../../../gifts/index.js';
import { ORDER_STATUSES } from '../../domain/order.entity.js';
import { CUSTOMER_CANCEL_REASONS, STAFF_CANCEL_REASONS } from '../../domain/cancellation.policy.js';

/** Which reasons and notes are allowed is a rule of the order: it answers `CANCEL_REASON_REQUIRED`. */
const reason = (allowed: readonly string[]) =>
  z
    .string()
    .trim()
    .max(40)
    .default('')
    .describe(`One of ${allowed.join(', ')}; "other" needs a note.`);
const note = z.string().trim().max(5000).default('');

export const cancelOrderSchema = z.object({ reason: reason(CUSTOMER_CANCEL_REASONS), note });
export type CancelOrderDto = z.output<typeof cancelOrderSchema>;

export const changeStatusSchema = z.discriminatedUnion('status', [
  z.object({ status: z.enum(['SHIPPED', 'DELIVERED']) }),
  z.object({ status: z.literal('CANCELLED'), reason: reason(STAFF_CANCEL_REASONS), note }),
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

const status = z.enum(ORDER_STATUSES);
const salesChannel = z.enum(['WEBSITE', 'COUNTER', 'ASSISTED']);

export const listOwnOrdersSchema = z.object({ tab: z.enum(ORDER_TABS).default('all'), ...pageQueryFields });
export type ListOwnOrdersDto = z.output<typeof listOwnOrdersSchema>;

/** `status` and `channel` may be repeated: `?status=SHIPPED&status=DELIVERED`. */
export const listOrdersSchema = z.object({
  q: z.string().trim().max(255).optional(),
  status: z.union([status, z.array(status)]).optional(),
  channel: z.union([salesChannel, z.array(salesChannel)]).optional(),
  attention: z.enum(ORDER_ATTENTIONS).optional(),
  sort: z.enum(ORDER_SORTS).default('createdAt'),
  direction: z.enum(['asc', 'desc']).default('desc'),
  ...pageQueryFields,
});
export type ListOrdersDto = z.output<typeof listOrdersSchema>;

const isoTime = z.iso.datetime();
const json = z.record(z.string(), z.unknown()).nullable();
const text = z.string().nullable();
const cancelRequest = z.object({
  reason: z.enum(CUSTOMER_CANCEL_REASONS),
  note: personal(text),
  requestedAt: isoTime,
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
  decidedAt: isoTime.nullable(),
  decisionNote: text,
});

const orderSchema = z.object({
  id: z.int(),
  userId: z.int().nullable(),
  status,
  salesChannel,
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
  gifts: givenGiftsResponseSchema,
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
  meeting: personal(json),
  handoverCode: personal(text),
  recipientName: personal(z.string()),
  phone: personal(z.string()),
  address: personal(z.string()),
  ward: personal(text),
  district: personal(text),
  city: personal(z.string()),
  provinceCode: personal(text),
  districtCode: personal(text),
  communeCode: personal(text),
  latitude: personal(z.number().nullable()),
  longitude: personal(z.number().nullable()),
  note: personal(text),
  confirmedAt: isoTime.nullable(),
  deliveredAt: isoTime.nullable(),
  returnWindowHours: z.int(),
  cancelReason: z
    .enum([...new Set([...CUSTOMER_CANCEL_REASONS, ...STAFF_CANCEL_REASONS, 'payment_timeout'])])
    .nullable(),
  cancelNote: personal(text),
  cancelledBy: z.enum(['customer', 'staff', 'system']).nullable(),
  cancelledAt: isoTime.nullable(),
  cancelRequest: cancelRequest.nullable(),
  cancellationFeeVnd: z.int(),
  createdAt: isoTime,
  updatedAt: isoTime,
});

const adminOrderSchema = orderSchema.extend({
  createdByUserId: z.int().nullable(),
  confirmedByUserId: z.int().nullable(),
  shippingQuote: personal(json),
  cancelRequest: cancelRequest.extend({ decidedByUserId: z.int().nullable() }).nullable(),
});

const transfer = z.object({
  id: z.int(),
  kind: z.enum(['receipt', 'topup', 'collection', 'refund']),
  amountVnd: z.int(),
  createdAt: isoTime,
});
const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), page: z.int(), perPage: z.int(), total: z.int() });

const openMoney = { outstandingVnd: z.int(), refundableVnd: z.int() };

export const ownOrderResponseSchema = orderSchema.extend({
  delivery: z.object({ carrierName: z.string(), estimatedDelivery: text, parcelCount: z.int() }).nullable(),
  ...openMoney,
  transfers: z.array(transfer),
  refunds: z.array(
    z.object({
      id: z.int(),
      status: z.enum(['requested', 'approved', 'completed', 'rejected', 'reconciliation']),
      amountVnd: z.int(),
      createdAt: isoTime,
      completedAt: isoTime.nullable(),
      paidFrom: z.object({ bankName: personal(text), maskedAccount: personal(z.string()) }).nullable(),
      isPayoutFailed: z.boolean(),
    }),
  ),
  isRefundedToSource: z.boolean(),
});
export const ownOrderPageResponseSchema = pageOf(ownOrderResponseSchema);
export const orderCountsResponseSchema = z.record(z.enum(ORDER_TABS), z.int());

export const adminOrderResponseSchema = adminOrderSchema.extend({
  ...openMoney,
  transfers: z.array(
    transfer.extend({ externalReference: z.string(), actorUserId: z.int().nullable(), reason: z.string() }),
  ),
});
export const adminOrderPageResponseSchema = pageOf(
  adminOrderSchema.extend({
    outstandingVnd: z.int(),
    customer: z
      .object({
        id: z.int(),
        email: personal(z.string()),
        firstName: personal(z.string()),
        lastName: personal(z.string()),
      })
      .nullable(),
  }),
);
export const orderStatsResponseSchema = z.object({
  processing: z.int(),
  toConfirm: z.int(),
  shipping: z.int(),
  receivableVnd: z.int(),
  unpaidOrders: z.int(),
  cancellationRequests: z.int(),
});
