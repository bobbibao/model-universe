import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, vndSchema } from '#platform/http/request.schema.js';
import { DISPOSAL_RULE } from '../../domain/pawn-disposal.policy.js';
import { PAWN_STATUSES } from '../../domain/pawn.entity.js';
import {
  accepted,
  change,
  conditionCaseResponse,
  customerResponse,
  details,
  eventsResponse,
  evidenceResponse,
  files,
  isoTime,
  largeVndSchema,
  newUnitShape,
  pawnEstimateResponse,
  requestShape,
  text,
  transferResponse,
  transferShape,
} from './trade-in.dto.js';

const MAX_COSTS = 12;

export const submitPawnSchema = z.object(newUnitShape);
export type SubmitPawnDto = z.output<typeof submitPawnSchema>;

const moment = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

/** What customers do with their own contract. */
export const ownPawnActionSchema = z.discriminatedUnion('action', [
  z.object({
    ...change,
    action: z.literal('accept'),
    termsAccepted: accepted,
    /** Whether the shop may sell the unit after the grace period; must be what the terms say. */
    disposalTermsAccepted: z.boolean(),
  }),
  z.object({ ...change, action: z.literal('attach_contract'), evidenceIds: files() }),
  z.object({ ...change, action: z.literal('request_extension'), proposedDueAt: moment, details }),
  z.object({ ...change, action: z.enum(['raise_dispute', 'cancel']), details }),
]);
export type OwnPawnActionDto = z.output<typeof ownPawnActionSchema>;

export const caseEvidenceSchema = z.object({ ...change, evidenceIds: files() });
export type CaseEvidenceDto = z.output<typeof caseEvidenceSchema>;

const proof = { details, evidenceIds: files() };
/** What staff do with a contract. Some steps need the finance or compliance scope. */
export const pawnActionSchema = z.discriminatedUnion('action', [
  z.object({
    ...change,
    action: z.literal('quote'),
    appraisalVnd: vndSchema,
    principalVnd: vndSchema,
    termDays: z.int().min(1).max(365),
    details: text(5000),
    disposalAfterGrace: z.boolean(),
  }),
  z.object({
    ...change,
    action: z.literal('confirm_contract'),
    contractReference: text(255),
    bilateralSignatureVerified: accepted,
  }),
  z.object({
    ...change,
    action: z.literal('receive_asset'),
    custodyReference: text(255),
    details,
    handoverVerified: accepted,
    conditionMatchesAgreement: accepted,
  }),
  z.object({ ...change, action: z.literal('extension_decision'), accepted: z.boolean(), details }),
  z.object({ ...change, action: z.literal('handback'), details, handoverVerified: accepted }),
  z.object({
    ...change,
    ...proof,
    action: z.literal('verify_documents'),
    identityVerified: accepted,
    ownershipVerified: accepted,
  }),
  z.object({ ...change, action: z.literal('mark_dispute'), details }),
  z.object({ ...change, ...proof, action: z.literal('resolve_dispute') }),
  z.object({
    ...change,
    ...proof,
    action: z.literal('record_notice'),
    servedAt: moment,
    /** The first day the shop may act on it. */
    eligibleAt: moment,
    noticeValidityVerified: accepted,
  }),
  z.object({ ...change, action: z.enum(['compliance_disposal', 'finance_disposal']), details }),
  z.object({
    ...change,
    action: z.literal('dispose'),
    details: text(5000),
    disposalReference: text(255),
    authorized: accepted,
    contractEligibilityVerified: accepted,
  }),
  z.object({
    ...change,
    ...proof,
    action: z.literal('title_transfer'),
    ownershipTransferVerified: accepted,
  }),
]);
export type PawnActionDto = z.output<typeof pawnActionSchema>;

export const recordPawnPaymentSchema = z.object({ ...change, ...transferShape, amountVnd: largeVndSchema });
export type RecordPawnPaymentDto = z.output<typeof recordPawnPaymentSchema>;

export const requestCreditRefundSchema = z.object({
  amountVnd: vndSchema,
  reason: text(1000),
  account: z.object({
    bank: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Choose the receiving bank from the list.'),
    number: z
      .string()
      .trim()
      .regex(/^\d{4,34}$/, 'The account number must be 4 to 34 digits.'),
    holder: text(150),
  }),
});
export type RequestCreditRefundDto = z.output<typeof requestCreditRefundSchema>;

export const publishPawnSchema = z.object({ ...change, actualPhotosVerified: accepted });
export type PublishPawnDto = z.output<typeof publishPawnSchema>;

export const offerDisposalSchema = z.object({
  ...change,
  orderItemId: idSchema,
  costs: z.array(z.object({ description: text(255), amountVnd: largeVndSchema, evidenceId: idSchema })).max(MAX_COSTS),
  agreementText: text(5000),
});
export type OfferDisposalDto = z.output<typeof offerDisposalSchema>;

/** The customer signs the statement about the sale of their unit, or refuses it. */
export const decideDisposalSchema = z.discriminatedUnion('decision', [
  z.object({ ...change, decision: z.literal('withdraw'), details }),
  z.object({
    ...change,
    decision: z.literal('accept'),
    termsAccepted: accepted,
    costsAccepted: accepted,
    /** Interest goes on until everything is settled. */
    accrualAcknowledged: z.boolean().default(false),
    evidenceIds: files(),
    /** Needed when a surplus goes back to the customer. */
    payoutAccount: z
      .object({ bankName: text(255), accountNumber: text(128), holderName: text(255) })
      .nullish()
      .transform((account) => account ?? null),
  }),
]);
export type DecideDisposalDto = z.output<typeof decideDisposalSchema>;

export const applyDisposalSchema = z.object({
  ...change,
  amendmentReference: text(255),
  bilateralSignatureVerified: accepted,
});
export type ApplyDisposalDto = z.output<typeof applyDisposalSchema>;

/** The customer paid what the sale did not cover, or gets the surplus after a second person approved it. */
export const disposalPaymentSchema = z.discriminatedUnion('kind', [
  z.object({ ...change, ...transferShape, kind: z.literal('repayment'), amountVnd: largeVndSchema }),
  z.object({
    kind: z.literal('surplus'),
    amountVnd: vndSchema,
    reason: text(1000),
    /** The account in the signed statement. */
    account: z.object({ bank: text(255), number: text(128), holder: text(255) }),
  }),
]);
export type DisposalPaymentDto = z.output<typeof disposalPaymentSchema>;

const status = z.enum(PAWN_STATUSES);
const refundStatus = z.enum(['requested', 'approved', 'completed', 'rejected', 'reconciliation']);
export const requestedRefundResponseSchema = z.object({
  id: z.int(),
  status: refundStatus,
  amountVnd: z.int(),
  createdAt: isoTime,
});

const balance = z.object({
  asOf: isoTime,
  days: z.int(),
  interestVnd: z.int(),
  capped: z.boolean(),
  collectedVnd: z.int(),
  remainingVnd: z.int(),
  principalOutstandingVnd: z.int().optional(),
  interestOutstandingVnd: z.int().optional(),
  availableCreditVnd: z.int().optional(),
  surplusCreditVnd: z.int().optional(),
  creditAppliedVnd: z.int().optional(),
});

const policy = z.object({
  calculation: z.literal('compound_0_3_v2').optional(),
  cashFlowClock: z.literal('elapsed_24h_periods').optional(),
  legalMode: z.enum(['simulation', 'approved']).optional(),
  approvalType: z.enum(['owner_operational', 'owner_rate_0_3']).optional(),
  legalReference: z.string().optional(),
  legalApprovedBy: z.int().optional(),
  dailyRateBasisPoints: z.literal([0, 3, 30]),
  dayCount: z.enum(['started_days', 'completed_days']),
  rounding: z.enum(['ceil', 'floor', 'nearest']),
  graceDays: z.int(),
  interestStopEvent: z.enum(['verified_repayment', 'asset_handback']),
});

const governanceRecord = z.object({
  by: z.int(),
  at: isoTime,
  reference: z.string(),
  evidenceIds: z.array(z.int()).optional(),
  settlement: balance.optional(),
});

const sale = {
  orderItemId: z.int(),
  orderId: z.int(),
  receiptId: z.int().nullable(),
  prepaymentId: z.int().nullish(),
  receiptReference: z.string(),
  refundIds: z.array(z.int()),
  netProceedsVnd: z.int(),
};

const statement = z.object({
  ...sale,
  status: z.enum(['offered', 'accepted']),
  rule: z.literal(DISPOSAL_RULE),
  accrualAcknowledged: z.boolean().optional(),
  previousProceedsVnd: z.int(),
  costs: z.array(
    z.object({
      description: z.string(),
      amountVnd: z.int(),
      evidenceId: z.int(),
      evidenceSha256: z.string(),
    }),
  ),
  asOf: isoTime,
  interestVnd: z.int(),
  principalAppliedVnd: z.int(),
  interestAppliedVnd: z.int(),
  remainingVnd: z.int(),
  surplusVnd: z.int(),
  agreementText: personal(z.string()),
  signatureEvidenceIds: z.array(z.int()),
  payoutAccount: z
    .object({ bankName: personal(z.string()), accountNumber: personal(z.string()), holderName: personal(z.string()) })
    .nullable(),
});

const extensionRequest = z.object({
  id: z.string().optional(),
  oldDueAt: isoTime.optional(),
  proposedDueAt: isoTime,
  reason: z.string(),
  creditDueVnd: z.int().optional(),
  projectedInterestVnd: z.int().optional(),
  principalOutstandingVnd: z.int().optional(),
  projectedDebtVnd: z.int().optional(),
  ceilingVnd: z.int().optional(),
  eligible: z.boolean().optional(),
});

const summaryShape = {
  ...requestShape,
  status,
  isOverdue: z.boolean(),
  webQuote: pawnEstimateResponse.nullable(),
  terms: z
    .object({
      conditionCase: conditionCaseResponse.nullish(),
      appraisalVnd: z.int(),
      principalVnd: z.int(),
      termDays: z.int(),
      contractText: z.string(),
      disposalAfterGrace: z.boolean(),
      policyVersion: z.int(),
      policy,
    })
    .nullable(),
  contractReference: z.string().nullable(),
  contractEvidenceIds: z.array(z.int()),
  custodyAt: isoTime.nullable(),
  custodyReference: z.string().nullable(),
  disbursedAt: isoTime.nullable(),
  dueAt: isoTime.nullable(),
  paidAt: isoTime.nullable(),
  handbackAt: isoTime.nullable(),
  disposedAt: isoTime.nullable(),
  disposalStatement: statement.nullable(),
  disposalSettledAt: isoTime.nullable(),
  extensionRequest: extensionRequest.nullable(),
  governance: z.object({
    identityVerified: z.boolean().optional(),
    ownershipVerified: z.boolean().optional(),
    disputed: z.boolean().optional(),
    documents: governanceRecord.optional(),
    dispute: z.object({ by: z.int(), at: isoTime, reason: z.string() }).optional(),
    resolution: governanceRecord.optional(),
    notice: z
      .object({
        by: z.int(),
        reference: z.string(),
        evidenceIds: z.array(z.int()).optional(),
        servedAt: isoTime,
        eligibleAt: isoTime,
        dueAt: isoTime.optional(),
      })
      .optional(),
    complianceApproval: governanceRecord.nullish(),
    financeApproval: governanceRecord.nullish(),
    titleTransfer: governanceRecord.nullish(),
  }),
};
export const pawnListResponseSchema = z.array(z.object(summaryShape));

export const pawnResponseSchema = z
  .object({
    ...summaryShape,
    extensionRequest: extensionRequest.extend({ creditReceivedVnd: z.int() }).nullable(),
    events: eventsResponse,
    evidence: evidenceResponse,
    payments: z.array(
      z.object({
        id: z.int(),
        pawnContractId: z.int(),
        actorUserId: z.int(),
        kind: z.enum(['disbursement', 'redemption', 'extension_credit', 'credit_refund']),
        amountVnd: z.int(),
        principalVnd: z.int(),
        interestVnd: z.int(),
        creditAppliedVnd: z.int(),
        extensionRequestId: z.string().nullable(),
        externalReference: z.string(),
        reason: z.string(),
        createdAt: isoTime,
      }),
    ),
    balance,
    simulation: z
      .object({
        rateDailyBasisPoints: z.int(),
        principalVnd: z.int(),
        days: z.int(),
        interestVnd: z.int(),
        owedVnd: z.int(),
      })
      .nullable(),
    redeemTransfer: transferResponse.nullable(),
    disposal: z
      .object({
        proceedsVnd: z.int(),
        costsVnd: z.int(),
        repaymentsVnd: z.int(),
        surplusPaidVnd: z.int(),
        principalAppliedVnd: z.int(),
        interestAppliedVnd: z.int(),
        interestVnd: z.int(),
        remainingVnd: z.int(),
        surplusVnd: z.int(),
        reconciliationRequired: z.boolean(),
        sales: z.array(z.object({ ...sale, recorded: z.boolean() })),
        entries: z.array(
          z.object({
            id: z.int(),
            pawnContractId: z.int(),
            kind: z.enum(['sale', 'sale_revision', 'repayment', 'surplus']),
            amountVnd: z.int(),
            costsVnd: z.int(),
            orderItemId: z.int().nullable(),
            externalReference: z.string().nullable(),
            statement: statement.nullable(),
            createdAt: isoTime,
          }),
        ),
        evidence: evidenceResponse,
      })
      .nullable(),
    refunds: z.array(requestedRefundResponseSchema),
  })
  .meta({ id: 'Pawn' });

export const pawnForAdminResponseSchema = pawnResponseSchema
  .extend({ customer: customerResponse })
  .meta({ id: 'PawnForAdmin' });
