import type { Buyback, Pawn } from '@/features/trade-in/utils/trade-in';

const ASSET = {
  ...{ name: 'HG Aerial', modelCode: 'HG-AERIAL', version: 'Đúng mẫu của shop', assemblyState: 'unassembled' as const },
  ...{ boxCondition: 'Còn hộp', accessories: 'Đủ phụ kiện', defects: 'Không lỗi', repairHistory: 'Nguyên bản' },
};
const SENT_AT = '2026-12-24T03:00:00.000Z';

export const buybackOf = (values: Partial<Buyback> = {}): Buyback => ({
  ...{ id: 5, code: 'TM5', userId: 7, version: 3, status: 'submitted', asset: ASSET, createdAt: SENT_AT },
  ...{ conditionCase: null, conditionCaseStatus: 'resolved', conditionCaseReviewNote: null, evidenceRequest: null },
  ...{ declaredIssues: [], inspectedIssues: null, comparison: null, inspection: null, inboundReference: null },
  estimate: {
    ...{ baseDeductionVnd: 126_000, deductionPerIssueVnd: 0, estimateVnd: 294_000, issueCount: 0 },
    ...{ issueDeductionVnd: 0, manualReview: null, referencePriceVnd: 420_000, ruleVersion: 'v1' },
  },
  ...{ preliminaryOffer: null, finalOffer: null, payout: null, returnTerms: null, reviewRequest: null },
  ...{ referenceCondition: 'new', referenceProductId: 3, referenceProduct: null, productId: null, policyVersion: null },
  ...{ tradeProductId: null, tradeProduct: null, tradeQuote: null, differenceTransfer: null },
  ...{ ownershipTransferredAt: null, evidence: [], inspectionEvidence: [] },
  events: [{ id: 1, requestId: 5, actorUserId: 7, action: 'submitted', details: {}, createdAt: SENT_AT }],
  ...values,
});

/** A trade the shop has inspected: the customer pays the difference. */
export const DECIDED_TRADE: Partial<Buyback> = {
  ...{ status: 'awaiting_acceptance', tradeProductId: 8, finalOffer: { amountVnd: 280_000, details: 'Hộp hơi móp.' } },
  tradeProduct: { id: 8, name: 'CD-08', priceVnd: 890_000, sku: 'CD-08', stock: 2 },
  tradeQuote: {
    ...{ productId: 8, itemPriceVnd: 890_000, buybackVnd: 280_000, differenceVnd: 610_000, revision: 1 },
    ...{ status: 'ready', refundApprovedByUserId: null },
  },
};

export const pawnOf = (values: Partial<Pawn> = {}): Pawn => ({
  ...{ id: 9, code: 'CC9', userId: 7, version: 2, status: 'submitted', asset: ASSET, createdAt: SENT_AT },
  ...{ conditionCase: null, conditionCaseStatus: 'resolved', conditionCaseReviewNote: null },
  webQuote: {
    ...{ amountVnd: 210_000, legalReviewRequired: true, manualReview: null, referencePriceVnd: 420_000 },
    ruleVersion: 'v1',
  },
  ...{ terms: null, simulation: null, governance: {}, contractReference: null, contractEvidenceIds: [] },
  ...{ custodyAt: null, custodyReference: null, disbursedAt: null, dueAt: null, paidAt: null, handbackAt: null },
  ...{
    disposalSettledAt: null,
    disposalStatement: null,
    disposal: null,
    disposedAt: null,
    isOverdue: false,
    extensionRequest: null,
  },
  balance: { asOf: SENT_AT, capped: false, collectedVnd: 0, days: 0, interestVnd: 0, remainingVnd: 0 },
  ...{ redeemTransfer: null, referenceCondition: 'new', referenceProductId: 3, productId: null },
  ...{ payments: [], refunds: [], evidence: [], events: [] },
  ...values,
});

const TERMS: Pawn['terms'] = {
  ...{ appraisalVnd: 400_000, principalVnd: 210_000, termDays: 30, disposalAfterGrace: true, policyVersion: 1 },
  contractText: 'Hợp đồng cầm cố thử.',
  policy: {
    ...{ calculation: 'compound_0_3_v2', dailyRateBasisPoints: 30, dayCount: 'completed_days', graceDays: 2 },
    ...{ interestStopEvent: 'verified_repayment', rounding: 'nearest' },
  },
};

export const QUOTED_PAWN: Partial<Pawn> = {
  ...{ status: 'quoted', terms: TERMS },
  simulation: { days: 30, interestVnd: 19_746, owedVnd: 229_746, principalVnd: 210_000, rateDailyBasisPoints: 30 },
};

export const RUNNING_PAWN: Partial<Pawn> = {
  ...QUOTED_PAWN,
  ...{ status: 'active', custodyAt: SENT_AT, disbursedAt: SENT_AT, dueAt: '2027-01-23T03:00:00.000Z' },
  balance: {
    ...{ asOf: SENT_AT, capped: false, collectedVnd: 0, days: 5, interestVnd: 3_169, remainingVnd: 213_169 },
    ...{ principalOutstandingVnd: 210_000, interestOutstandingVnd: 3_169 },
  },
  redeemTransfer: { amountVnd: 213_169, memo: 'CC9', account: null },
};
