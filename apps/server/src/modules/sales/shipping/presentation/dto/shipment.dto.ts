import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { SHIPMENT_STATUSES } from '../../domain/shipment.entity.js';

const whole = (min: number, max: number) => z.int().min(min).max(max);
const reason = z.string().trim().min(3).max(500);
const optionalReason = reason.nullish().transform((value) => value ?? null);

const measuredPackageSchema = z.object({
  weightGram: whole(1, 50_000),
  lengthCm: whole(1, 200),
  widthCm: whole(1, 200),
  heightCm: whole(1, 200),
  fragile: z.boolean().default(true),
  note: z.string().trim().max(300).nullable().default(null),
});

export const quoteWaybillSchema = z.object({
  parcelIndex: whole(1, 20).default(1),
  package: measuredPackageSchema.nullable().default(null).describe('What staff measured; `null` as planned.'),
});
export type QuoteWaybillDto = z.output<typeof quoteWaybillSchema>;

export const bookWaybillSchema = quoteWaybillSchema.extend({
  requestKey: z
    .string()
    .regex(/^[A-Za-z0-9:_-]{8,128}$/)
    // Those of the server start with `auto:`.
    .refine((key) => !key.startsWith('auto:'), 'Choose another key.')
    .describe('The same key never makes two waybills.'),
  carrierId: z.int().positive().nullable().default(null).describe('`null`: the carrier the customer paid for.'),
});
export type BookWaybillDto = z.output<typeof bookWaybillSchema>;

export const cancelWaybillSchema = z.object({ reason });
export type CancelWaybillDto = z.output<typeof cancelWaybillSchema>;

export const correctShipmentSchema = z.object({
  /** To cancel a waybill is a route of its own, because the carrier has to know. */
  status: z.enum(SHIPMENT_STATUSES).exclude(['CREATED', 'CANCELLED']),
  reason: optionalReason,
});
export type CorrectShipmentDto = z.output<typeof correctShipmentSchema>;

export const replanPackagesSchema = z.object({
  expectedVersion: z.int().min(0).describe('0 for an order without a plan.'),
  alternative: z.int().min(0).nullable().default(null).describe('Its place in `alternatives`; `null` plans again.'),
  note: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((value) => value ?? null),
});
export type ReplanPackagesDto = z.output<typeof replanPackagesSchema>;

const vnd = z.int();
const isoTime = z.iso.datetime();
const shipmentFields = {
  id: z.int(),
  parcelIndex: z.int(),
  parcelCount: z.int(),
  status: z.enum(SHIPMENT_STATUSES),
  carrierName: z.string().nullable(),
  trackingCode: z.string().nullable(),
  trackingUrl: z.string().nullable(),
  codAmountVnd: vnd,
  createdAt: isoTime,
};

export const ownShipmentsResponseSchema = z.array(
  z.object({
    ...shipmentFields,
    history: z.array(z.object({ status: z.enum(SHIPMENT_STATUSES), reason: z.string().nullable(), at: isoTime })),
  }),
);

const packagePlanSchema = z.object({
  algorithmVersion: z.string(),
  carrierId: z.int().nullable(),
  carrierRuleVerified: z.boolean(),
  parcels: z.array(
    z.object({
      index: z.int(),
      cartonCode: z.string(),
      cartonName: z.string(),
      outerCm: z.array(z.number()),
      actualWeightGram: z.int(),
      volumetricWeightGram: z.int(),
      billableWeightGram: z.int(),
      feeVnd: vnd,
      goodsValueVnd: vnd,
      items: z.array(z.object({ orderItemId: z.int(), productId: z.int(), name: z.string(), quantity: z.int() })),
      placements: z.array(z.record(z.string(), z.unknown())),
    }),
  ),
  carrierFeeVnd: vnd,
  cartonVnd: vnd,
  handlingVnd: vnd,
  totalVnd: vnd,
});

export const orderDeliveryResponseSchema = z.object({
  shipments: z.array(
    z.object({
      ...shipmentFields,
      shopCode: z.string(),
      mode: z.enum(['live', 'simulate']),
      carrierId: z.int().nullable(),
      trackingNumber: z.string().nullable(),
      shippingFeeVnd: vnd,
      package: measuredPackageSchema.extend({
        fragile: z.boolean(),
        note: z.string().nullable(),
        declaredValueVnd: vnd,
      }),
      recipient: z.object({
        name: personal(z.string()),
        phone: personal(z.string()),
        address: personal(z.string()),
        ward: personal(z.string().nullable()),
        district: personal(z.string().nullable()),
        city: personal(z.string()),
        provinceCode: personal(z.string().nullable()),
        districtCode: personal(z.string().nullable()),
        communeCode: personal(z.string().nullable()),
        note: personal(z.string().nullable()),
      }),
      packagePlanId: z.int().nullable(),
      failureReason: z.string().nullable(),
      isUnanswered: z.boolean(),
      createdByUserId: z.int().nullable(),
      lastSyncedAt: isoTime.nullable(),
      printedAt: isoTime.nullable(),
      history: z.array(
        z.object({
          status: z.enum(SHIPMENT_STATUSES),
          isApplied: z.boolean(),
          reason: z.string().nullable(),
          carrierStatus: z.string().nullable(),
          actorUserId: z.int().nullable(),
          details: personal(z.record(z.string(), z.unknown())),
          at: isoTime,
        }),
      ),
    }),
  ),
  plan: z
    .object({
      id: z.int(),
      version: z.int(),
      plan: packagePlanSchema,
      alternatives: z.array(packagePlanSchema),
      estimatedProductIds: z.array(z.int()),
      chargedFeeVnd: vnd,
      createdByUserId: z.int().nullable(),
      note: z.string().nullable(),
      createdAt: isoTime,
    })
    .nullable(),
});

export const carrierQuotesResponseSchema = z.array(
  z.object({
    carrierId: z.int(),
    carrierName: z.string(),
    shipmentFeeVnd: vnd,
    insuranceFeeVnd: vnd,
    feeVnd: vnd,
    estimatedPickup: z.string().nullable(),
    estimatedDelivery: z.string().nullable(),
  }),
);

export const webhookTokenSchema = z.object({ token: z.string().max(200).default('') });
export type WebhookTokenDto = z.output<typeof webhookTokenSchema>;

export const carrierNoticeResponseSchema = z.object({ recorded: z.boolean() });
export type CarrierNoticeResponseDto = z.output<typeof carrierNoticeResponseSchema>;
