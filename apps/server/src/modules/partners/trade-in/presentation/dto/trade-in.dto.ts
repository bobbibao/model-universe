import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { bankReferenceSchema, idSchema } from '#platform/http/request.schema.js';
import { ISSUE_TYPES } from '../../domain/buyback-price.policy.js';
import { ITEM_TYPES } from '../../domain/condition-case.policy.js';
import { ASSEMBLY_STATES } from '../../domain/trade-in-asset.js';

// What buyback, pawn and valuation share.

/** Appraisals may be larger than other amounts of the shop. */
const MAX_AMOUNT_VND = 4_294_967_294;
const MAX_ISSUES = 30;
const MAX_ISSUE_QUANTITY = 50;
const MAX_FILES = 12;

export const isoTime = z.iso.datetime();
export const accepted = z.literal(true);
export const text = (max = 1500) => z.string().trim().min(1).max(max);
export const details = text();
export const largeVndSchema = z.int().min(1).max(MAX_AMOUNT_VND);
/** The version of the request the person saw. */
export const change = { expectedVersion: z.int().min(0) };

export const files = (min = 1) =>
  z
    .array(idSchema)
    .min(min)
    .max(MAX_FILES)
    .refine((ids) => new Set(ids).size === ids.length, 'Name each file once.');

export const issuesSchema = z
  .array(
    z
      .object({
        type: z.enum(ISSUE_TYPES),
        quantity: z.int().min(1).max(MAX_ISSUE_QUANTITY),
        description: z.string().trim().max(500).default(''),
      })
      .refine(({ type, description }) => type !== 'other' || description !== '', 'Describe every other issue.'),
  )
  .max(MAX_ISSUES)
  .default([]);

const conditions = z.array(idSchema).max(100);
/** How the customer describes a unit: like a product of the shop, or by its model and conditions. */
const unitShape = {
  referenceProductId: idSchema.optional(),
  referenceCondition: z.enum(ITEM_TYPES).optional(),
  modelFamilyId: idSchema.optional(),
  itemTypeKey: z.enum(ITEM_TYPES).optional(),
  conditionNodeIds: conditions.optional(),
  otherCondition: z.string().trim().max(2000).optional(),
};

/** At least three photos of the real unit. */
export const newUnitShape = {
  ...unitShape,
  asset: z.object({
    name: text(255),
    modelCode: details,
    version: details,
    assemblyState: z.enum(ASSEMBLY_STATES),
    boxCondition: details,
    accessories: details,
    defects: details,
    repairHistory: details,
  }),
  evidenceIds: files(3),
};

/** Staff write down money they saw on the bank statement, never money somebody says they sent. */
export const transferShape = { externalReference: bankReferenceSchema, details, moneyVerified: accepted };

/** An admin decides what the unit of a request is. */
export const reviewConditionCaseSchema = z.discriminatedUnion('action', [
  z.object({
    ...change,
    action: z.literal('approve'),
    details: text(2000),
    itemTypeKey: z.enum(ITEM_TYPES).optional(),
    conditionNodeIds: conditions.optional(),
    modelFamilyId: idSchema.optional(),
    baseProductId: idSchema.optional(),
    salePriceVnd: z.int().min(1).max(1_000_000_000).optional(),
  }),
  z.object({ ...change, action: z.enum(['request_evidence', 'reject']), details: text(2000) }),
]);
export type ReviewConditionCaseDto = z.output<typeof reviewConditionCaseSchema>;

export const takeIntoStockSchema = z.object({
  ...change,
  productId: idSchema,
  details,
  /** The product shows photos of this very unit. */
  actualPhotosVerified: accepted,
});
export type TakeIntoStockDto = z.output<typeof takeIntoStockSchema>;

// Answers

export const issueResponse = z.object({ type: z.enum(ISSUE_TYPES), quantity: z.int(), description: z.string() });

const assetResponse = z.object({
  name: z.string(),
  modelCode: z.string(),
  version: z.string(),
  assemblyState: z.enum(ASSEMBLY_STATES),
  boxCondition: z.string(),
  accessories: z.string(),
  defects: z.string(),
  repairHistory: z.string(),
});

export const conditionCaseResponse = z.object({
  modelFamilyId: z.int().nullable(),
  itemTypeKey: z.enum(ITEM_TYPES),
  conditionNodeIds: z.array(z.int()),
  labels: z.array(z.string()),
  otherCondition: z.string(),
  productId: z.int().nullable(),
  salePriceVnd: z.int().nullable(),
  approvedAt: isoTime.nullable(),
  capturedAt: isoTime,
});

/** What both kinds of requests say about themselves. */
export const requestShape = {
  id: z.int(),
  code: z.string(),
  userId: z.int(),
  version: z.int(),
  asset: assetResponse,
  conditionCase: conditionCaseResponse.nullable(),
  conditionCaseStatus: z.enum(['pending', 'resolved', 'needs_evidence', 'rejected']).nullable(),
  conditionCaseReviewNote: z.string().nullable(),
  referenceProductId: z.int().nullable(),
  referenceCondition: z.enum(ITEM_TYPES),
  productId: z.int().nullable(),
  createdAt: isoTime,
};

export const buybackEstimateResponse = z.object({
  ruleVersion: z.string(),
  referencePriceVnd: z.int().nullable(),
  baseDeductionVnd: z.int().nullable(),
  issueCount: z.int(),
  deductionPerIssueVnd: z.int(),
  issueDeductionVnd: z.int(),
  estimateVnd: z.int().nullable(),
  manualReview: z
    .enum([
      'no_reference_price',
      'reference_not_approved',
      'price_too_low',
      'issues_declared',
      'above_tier_table',
      'zero_estimate',
      'serious_damage',
    ])
    .nullable(),
});

export const pawnEstimateResponse = z.object({
  ruleVersion: z.string(),
  referencePriceVnd: z.int().nullable(),
  amountVnd: z.int().nullable(),
  manualReview: z.enum(['no_reference_price', 'reference_not_approved']).nullable(),
  legalReviewRequired: z.literal(true),
});

const productShape = { id: z.int(), name: z.string(), sku: z.string() };
export const productResponse = z.object({ ...productShape, priceVnd: z.int() });

export const eventsResponse = z.array(
  z.object({
    id: z.int(),
    requestId: z.int(),
    /** `null`: the shop's own clock. */
    actorUserId: z.int().nullable(),
    action: z.string(),
    details: personal(z.record(z.string(), z.unknown())),
    createdAt: isoTime,
  }),
);

export const evidenceResponse = z.array(
  z.object({
    id: z.int(),
    originalName: personal(z.string()),
    mimeType: z.string(),
    purpose: z.enum(['buyback', 'buyback_inspection', 'pawn', 'pawn_settlement']),
    sizeBytes: z.int(),
    sha256: z.string(),
    createdAt: isoTime,
  }),
);

export const transferResponse = z.object({
  amountVnd: z.int(),
  memo: z.string(),
  account: z.object({ bankName: z.string(), accountNumber: z.string(), accountHolder: z.string() }).nullable(),
});

export const customerResponse = z
  .object({
    id: z.int(),
    name: personal(z.string()),
    email: personal(z.string()),
    phone: personal(z.string().nullable()),
  })
  .nullable();

export const matchUnitSchema = z.object(unitShape);
export type MatchUnitDto = z.output<typeof matchUnitSchema>;

export const estimateUnitSchema = z.object({
  ...unitShape,
  declaredIssues: issuesSchema,
  seriousDamage: z.boolean().default(false),
});
export type EstimateUnitDto = z.output<typeof estimateUnitSchema>;

export const unitEstimateResponseSchema = z.object({
  conditionCase: conditionCaseResponse,
  referenceProduct: z.object({ ...productShape, priceVnd: z.int().nullable() }).nullable(),
  estimate: buybackEstimateResponse,
});

const quoteShape = {
  buyback: buybackEstimateResponse,
  pawn: pawnEstimateResponse.extend({ simulation: z.array(z.object({ days: z.int(), owedVnd: z.int() })) }),
};
export const valuationResponseSchema = z.object({
  product: z.object({
    ...productShape,
    slug: z.string(),
    imageUrl: z.string(),
    brandName: z.string(),
    modelCode: z.string().nullable(),
    condition: z.string(),
    listPriceVnd: z.int(),
    memberPriceVnd: z.int(),
  }),
  ...quoteShape,
  conditions: z.object({ new: z.object(quoteShape), preowned: z.object(quoteShape) }),
});
