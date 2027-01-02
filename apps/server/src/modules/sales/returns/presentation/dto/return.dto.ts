import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import {
  bankReferenceSchema,
  pageQueryFields,
  POSTGRES_INTEGER_MAX,
  vndSchema,
} from '#platform/http/request.schema.js';
import { RETURN_ACTIONS } from '../../application/ports/return.repository.interface.js';
import { RETURN_STAGES, RETURN_TURNS } from '../../domain/complaint.policy.js';
import {
  RECEIVED_CONDITIONS,
  RESOLUTION_STATUSES,
  RETURN_REASONS,
  RETURN_STATUSES,
  SUPPORT_OUTCOMES,
} from '../../domain/return.entity.js';

const bodyId = z.int().min(1).max(POSTGRES_INTEGER_MAX);
const text = z.string().trim().min(1).max(1000);
const optionalNote = z
  .string()
  .trim()
  .max(1000)
  .nullish()
  .transform((note) => (note?.length ? note : null));
const expectedVersion = z.int().min(0);
/** An amount that may be nothing. */
const amountSchema = z.int().min(0).max(POSTGRES_INTEGER_MAX);

const wantedLines = z
  .array(z.object({ orderItemId: bodyId, quantity: z.int().min(1).max(999), reason: z.enum(RETURN_REASONS) }))
  .min(1)
  .max(100);
const evidenceIds = z.array(bodyId).max(12);

export const requestReturnSchema = z.object({
  orderId: bodyId,
  lines: wantedLines,
  note: optionalNote,
  /** The files the customer uploaded for a return, with the video of opening the parcel. */
  evidenceIds,
});
export type RequestReturnDto = z.output<typeof requestReturnSchema>;

export const addEvidenceSchema = z.object({ evidenceIds: evidenceIds.min(1), note: optionalNote });
export type AddEvidenceDto = z.output<typeof addEvidenceSchema>;

export const openComplaintSchema = z.object({
  orderId: bodyId,
  lines: wantedLines,
  note: text,
  evidenceIds: evidenceIds.default([]),
});
export type OpenComplaintDto = z.output<typeof openComplaintSchema>;

export const askForEvidenceSchema = z.object({ note: text });
export type AskForEvidenceDto = z.output<typeof askForEvidenceSchema>;

export const answerOfferSchema = z.object({
  expectedVersion,
  decision: z.enum(['accepted', 'rejected']),
  note: text.optional(),
});
export type AnswerOfferDto = z.output<typeof answerOfferSchema>;

export const listReturnsSchema = z.object({
  ...pageQueryFields,
  /** Whose turn it is. */
  turn: z.enum(RETURN_TURNS).optional(),
  /** `KN12`, `MU12` or a number. */
  q: z.string().trim().max(50).optional(),
});
export type ListReturnsDto = z.output<typeof listReturnsSchema>;

export const reviewReturnSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('RECEIVED'),
    findings: z
      .array(z.object({ lineId: bodyId, condition: z.enum(RECEIVED_CONDITIONS), refundAmountVnd: amountSchema }))
      .min(1)
      .max(100),
    note: optionalNote,
  }),
  z.object({ decision: z.literal('REJECTED'), note: text }),
]);
export type ReviewReturnDto = z.output<typeof reviewReturnSchema>;

const offerFields = { expectedVersion, details: text };
export const offerSupportSchema = z.discriminatedUnion('outcome', [
  z.object({ ...offerFields, outcome: z.literal('repair') }),
  z.object({
    ...offerFields,
    outcome: z.enum(['parts', 'exchange']),
    productId: bodyId,
    quantity: z.int().min(1).max(999),
  }),
  z.object({
    ...offerFields,
    outcome: z.enum(['partial_refund', 'full_refund', 'compensation']),
    refundVnd: vndSchema,
  }),
]);
export type OfferSupportDto = z.output<typeof offerSupportSchema>;

export const fulfillOfferSchema = z.object({
  expectedVersion,
  externalReference: text.toUpperCase(),
  details: text,
  isMoneyVerified: z.boolean().default(false),
  isHandoverVerified: z.boolean().default(false),
});
export type FulfillOfferDto = z.output<typeof fulfillOfferSchema>;

const lineRefund = z.object({ orderItemId: bodyId, merchandiseVnd: amountSchema });
export const refundSaleSchema = z
  .object({
    externalReference: bankReferenceSchema,
    merchandiseVnd: amountSchema,
    shippingVnd: amountSchema.default(0),
    reason: text,
    isMoneyVerified: z.literal(true, 'Check first that the money left the bank account.'),
    /** Needed when one of the goods came from a pawn. */
    lineRefunds: z.array(lineRefund).min(1).max(100).nullish(),
  })
  .refine(({ merchandiseVnd, shippingVnd }) => merchandiseVnd + shippingVnd > 0, {
    error: 'Say how much went back.',
    path: ['merchandiseVnd'],
  });
export type RefundSaleDto = z.output<typeof refundSaleSchema>;

const id = z.int();
const vnd = z.int();
const isoTime = z.iso.datetime();
const terms = z.object({
  outcome: z.enum(SUPPORT_OUTCOMES),
  details: z.string(),
  refundVnd: vnd,
  replacement: z
    .object({
      productId: id,
      name: z.string(),
      sku: z.string(),
      imageUrl: z.string(),
      quantity: z.int(),
      condition: z.string(),
      scale: z.string().nullable(),
      defects: z.array(z.string()),
      includedAccessories: z.array(z.string()),
      assemblyState: z.string(),
      boxCondition: z.string().nullable(),
    })
    .nullish(),
});

const returnSchema = z.object({
  id,
  code: z.string().nullable(),
  stage: z.enum(RETURN_STAGES),
  orderId: id,
  status: z.enum(RETURN_STATUSES),
  customerNote: personal(z.string().nullable()),
  adminNote: z.string().nullable(),
  receivedAt: isoTime.nullable(),
  processedAt: isoTime.nullable(),
  resolutionVersion: z.int(),
  resolutionStatus: z.enum(RESOLUTION_STATUSES).nullable(),
  resolutionTerms: terms.nullable(),
  confirmedAt: isoTime.nullable(),
  isOpenedByShop: z.boolean(),
  evidenceRequest: z.object({ note: z.string(), dueAt: isoTime }).nullable(),
  createdAt: isoTime,
  lines: z.array(
    z.object({
      id,
      orderItemId: id,
      productId: id,
      productName: z.string(),
      imageUrl: z.string(),
      unitPriceVnd: vnd,
      quantity: z.int(),
      reason: z.enum(RETURN_REASONS),
      condition: z.enum(RECEIVED_CONDITIONS).nullable(),
      refundAmountVnd: vnd.nullable(),
      restockedAt: isoTime.nullable(),
    }),
  ),
});

export const returnOptionsResponseSchema = z.object({
  refusal: z.enum(['not_delivered', 'window_ended']).nullable(),
  deadline: isoTime.nullable(),
  lines: z.array(z.object({ orderItemId: id, returnable: z.int() })),
  returns: z.array(returnSchema),
});

export const returnDetailResponseSchema = returnSchema.extend({
  evidence: z.array(z.object({ id, originalName: personal(z.string()), mimeType: z.string() })),
  events: z.array(
    z.object({
      id,
      action: z.enum(RETURN_ACTIONS),
      version: z.int(),
      note: z.string().nullable(),
      fulfillment: z.object({ externalReference: z.string(), details: z.string() }).nullable(),
      createdAt: isoTime,
    }),
  ),
});

const customer = z
  .object({ id, name: personal(z.string()), email: personal(z.string()), phone: personal(z.string().nullable()) })
  .nullable();
export const returnPageResponseSchema = z.object({
  items: z.array(returnSchema.extend({ customer })),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});
export const adminReturnResponseSchema = returnDetailResponseSchema.extend({
  customer,
  order: z.object({ totalVnd: vnd, deliveredAt: isoTime.nullable(), createdAt: isoTime }),
  refundLimits: z.object({ orderVnd: vnd, lines: z.array(z.object({ lineId: id, maxVnd: vnd })) }).nullable(),
});

export const saleRefundResponseSchema = z.object({
  id,
  orderId: id,
  actorUserId: id,
  externalReference: z.string(),
  merchandiseVnd: vnd,
  shippingVnd: vnd,
  lineRefunds: z.array(z.object({ orderItemId: id, merchandiseVnd: vnd })).nullable(),
  reason: z.string(),
  createdAt: isoTime,
});
export const saleRefundsResponseSchema = z.object({
  refunds: z.array(saleRefundResponseSchema),
  left: z.object({ merchandiseVnd: vnd, shippingVnd: vnd }),
});
