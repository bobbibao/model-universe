import { z } from 'zod';
import { idSchema, vndSchema } from '#platform/http/request.schema.js';
import { BUYBACK_STATUSES } from '../../domain/buybacks/buyback.entity.js';
import { LISTING_CHECKS } from '../../domain/units/listing-qc.js';
import {
  accepted,
  buybackEstimateResponse,
  change,
  customerResponse,
  details,
  eventsResponse,
  evidenceResponse,
  files,
  isoTime,
  issueResponse,
  issuesSchema,
  newUnitShape,
  productResponse,
  requestShape,
  text,
  transferResponse,
  transferShape,
} from './trade-in.dto.js';

export const submitBuybackSchema = z.object({
  ...newUnitShape,
  declaredIssues: issuesSchema,
  seriousDamage: z.boolean().default(false),
  /** The product the customer wants instead of money. */
  tradeProductId: idSchema.optional(),
  /** The customer describes the unit honestly, and knows that the price is an estimate until the inspection. */
  confirmations: accepted,
});
export type SubmitBuybackDto = z.output<typeof submitBuybackSchema>;

/** What customers do with their own request. */
export const ownBuybackActionSchema = z.discriminatedUnion('action', [
  z.object({ ...change, action: z.literal('add_evidence'), evidenceIds: files(), details: details.optional() }),
  z.object({
    ...change,
    action: z.literal('send_item'),
    inboundReference: text(255),
    /** The shop pays no cash on delivery for a unit it has not seen. */
    inboundCod: z.literal(false),
  }),
  z.object({ ...change, action: z.enum(['request_review', 'reject', 'cancel']), details }),
  z.object({ ...change, action: z.enum(['accept', 'accept_return']) }),
]);
export type OwnBuybackActionDto = z.output<typeof ownBuybackActionSchema>;

const handedOver = { handoverVerified: accepted };
/** What staff do with a request. */
export const buybackActionSchema = z.discriminatedUnion('action', [
  z.object({ ...change, action: z.enum(['request_evidence', 'return_offer']), details }),
  z.object({ ...change, action: z.literal('preliminary_offer'), amountVnd: vndSchema.nullish(), details }),
  z.object({ ...change, ...handedOver, action: z.literal('received'), details }),
  z.object({
    ...change,
    action: z.literal('final_offer'),
    /** Left out: the amount of the rule. */
    amountVnd: vndSchema.nullish(),
    details,
    inspectedIssues: issuesSchema,
    seriousDamage: z.boolean().default(false),
    inspectionEvidenceIds: files(0).default([]),
    conditionMatchesApproved: z.boolean().default(false),
  }),
  z.object({ ...change, action: z.literal('approve_trade_refund') }),
  z.object({ ...change, ...handedOver, action: z.literal('return_dispatched'), inboundReference: text(255) }),
]);
export type BuybackActionDto = z.output<typeof buybackActionSchema>;

/** 0 only for a trade without a difference. */
export const settleBuybackSchema = z.object({
  ...change,
  ...transferShape,
  amountVnd: z.literal(0).or(vndSchema),
});
export type SettleBuybackDto = z.output<typeof settleBuybackSchema>;

export const reviewUnitSchema = z.object({
  ...change,
  productId: idSchema,
  details,
  checks: z.partialRecord(z.enum(LISTING_CHECKS), z.boolean()).default({}),
});
export type ReviewUnitDto = z.output<typeof reviewUnitSchema>;

export const publishBuybackSchema = z.object(change);
export type PublishBuybackDto = z.output<typeof publishBuybackSchema>;

const offer = z.object({
  amountVnd: z.int(),
  details: z.string(),
  basis: z.enum(['formula', 'manual']).optional(),
});

const summaryShape = {
  ...requestShape,
  status: z.enum(BUYBACK_STATUSES),
  declaredIssues: z.array(issueResponse),
  estimate: buybackEstimateResponse.nullable(),
  inspectedIssues: z.array(issueResponse).nullable(),
  comparison: z
    .object({
      declaredIssueCount: z.int(),
      inspectedIssueCount: z.int(),
      newIssueCount: z.int(),
      resolvedIssueCount: z.int(),
      initialDeductionVnd: z.int(),
      finalDeductionVnd: z.int(),
      deductionDifferenceVnd: z.int(),
    })
    .nullable(),
  evidenceRequest: z.string().nullable(),
  reviewRequest: z.string().nullable(),
  preliminaryOffer: offer.nullable(),
  finalOffer: offer.nullable(),
  inboundReference: z.string().nullable(),
  inspection: z.string().nullable(),
  policyVersion: z.int().nullable(),
  ownershipTransferredAt: isoTime.nullable(),
  returnTerms: z.object({ details: z.string(), accepted: z.boolean(), tracking: z.string().nullable() }).nullable(),
  tradeProductId: z.int().nullable(),
  tradeQuote: z
    .object({
      revision: z.int(),
      productId: z.int(),
      itemPriceVnd: z.int(),
      buybackVnd: z.int().nullable(),
      differenceVnd: z.int().nullable(),
      status: z.enum(['incomplete', 'ready', 'accepted', 'settled']),
      refundApprovedByUserId: z.int().nullable(),
    })
    .nullable(),
};
export const buybackListResponseSchema = z.array(z.object(summaryShape));

export const buybackResponseSchema = z
  .object({
    ...summaryShape,
    events: eventsResponse,
    evidence: evidenceResponse,
    inspectionEvidence: evidenceResponse,
    payout: z
      .object({
        id: z.int(),
        buybackRequestId: z.int(),
        actorUserId: z.int(),
        amountVnd: z.int(),
        direction: z.enum(['shop_pays', 'customer_pays']),
        externalReference: z.string(),
        reason: z.string(),
        createdAt: isoTime,
      })
      .nullable(),
    referenceProduct: productResponse.nullable(),
    tradeProduct: productResponse.extend({ stock: z.int() }).nullable(),
    differenceTransfer: transferResponse.nullable(),
  })
  .meta({ id: 'Buyback' });

export const buybackForAdminResponseSchema = buybackResponseSchema
  .extend({
    customer: customerResponse,
    review: z
      .object({
        id: z.int(),
        buybackRequestId: z.int(),
        productId: z.int(),
        checks: z.record(z.enum(LISTING_CHECKS), z.boolean()),
        failed: z.array(z.enum(LISTING_CHECKS)),
        result: z.enum(['passed', 'failed']),
        notes: z.string(),
        reviewerUserId: z.int(),
        reviewedAt: isoTime,
        listingDigest: z.string(),
        invalidatedAt: isoTime.nullable(),
        invalidatedReason: z.string().nullable(),
      })
      .nullable(),
    listing: z.object({ id: z.int(), sku: z.string(), isArchived: z.boolean(), stock: z.int() }).nullable(),
  })
  .meta({ id: 'BuybackForAdmin' });
