import { parseVoucherPolicy, POINTS_HOLD_MAX_DAYS, STOCK_COST_METHODS } from '@mu/domain';
import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';

export const POLICY_NAMES = [
  'reservation',
  'loyalty',
  'pawn',
  'marketplace',
  'buyback',
  'voucher',
  'stock-cost',
] as const;
export type PolicyName = (typeof POLICY_NAMES)[number];
export type PolicySettings = Readonly<Record<string, unknown>>;

// Each rule the code of the shop can follow is named, so the person who approves says yes to every one of them.
// Settings a schema does not name are kept as they are.
const reservation = z.looseObject({
  priceBasis: z.literal('net_merchandise'),
  dayCutoff: z.literal('elapsed_24h'),
  extensionMode: z.literal('original_start_tiers'),
  ruleVersion: z.literal('hold-deposit-2026-10-28'),
});

const loyalty = z.looseObject({
  rewardTable: z.literal('source_shared_v1'),
  stacking: z.enum(['v6.2', 'one_primary', 'marketplace_v1']),
  refundRounding: z.literal('cumulative_net'),
  lifetimeRefund: z.literal('reverse_earned'),
  voucherExpiryDays: z.int().min(1),
  returnControlDays: z.int().min(0).max(POINTS_HOLD_MAX_DAYS),
});

const marketplace = z.looseObject({
  commissionBasisPoints: z.int().min(0).max(2000),
  guaranteeBasisPoints: z.literal(1000),
  guaranteeRounding: z.enum(['ceil', 'floor', 'nearest']),
  settlementDelayDays: z.int().min(0),
  shippingAllocation: z.literal('per_seller_quote'),
});

const buyback = z.looseObject({ inboundCod: z.literal('not_supported') });

const pawn = z
  .looseObject({
    dailyRateBasisPoints: z.union([z.literal(0), z.literal(30)]),
    cashFlowClock: z.literal('elapsed_24h_periods'),
    dayCount: z.literal('completed_days'),
    rounding: z.literal('nearest'),
    calculation: z.literal('compound_0_3_v2'),
    graceDays: z.literal(2),
    interestStopEvent: z.literal('verified_repayment'),
    legalMode: z.enum(['simulation', 'approved']),
  })
  .refine(
    ({ approvalType, dailyRateBasisPoints, legalMode }) =>
      approvalType !== 'owner_operational' || (dailyRateBasisPoints === 0 && legalMode === 'approved'),
    { path: ['approvalType'], error: 'An operational approval is only for a pawn without interest.' },
  )
  .refine(
    ({ approvalType, dailyRateBasisPoints, legalMode }) =>
      approvalType !== 'owner_rate_0_3' || (dailyRateBasisPoints === 30 && legalMode === 'approved'),
    { path: ['approvalType'], error: 'The rate of 0.3% a day needs 30 basis points and a recorded approval.' },
  )
  .refine(
    ({ legalMode, legalReference }) =>
      legalMode !== 'approved' ||
      (typeof legalReference === 'string' && legalReference.trim().length >= 8 && legalReference.length <= 1000),
    { path: ['legalReference'], error: 'Record the completed legal approval and its reference.' },
  );

const voucher = z.looseObject({}).superRefine((settings, context) => {
  try {
    parseVoucherPolicy(settings);
  } catch (error) {
    context.addIssue({ code: 'custom', message: (error as Error).message });
  }
});

const SCHEMAS: Readonly<Record<PolicyName, z.ZodType<PolicySettings>>> = {
  'stock-cost': z.looseObject({ method: z.enum(STOCK_COST_METHODS) }),
  reservation,
  loyalty,
  pawn,
  marketplace,
  buyback,
  voucher,
};

const LEGAL_FIELDS: ReadonlySet<string> = new Set(['legalReference', 'legalApprovedBy']);

/** A pawn with interest or cash for real customers, not a simulation. */
export const isLegalApproval = (name: PolicyName, { legalMode }: PolicySettings): boolean =>
  name === 'pawn' && legalMode === 'approved';

/** The settings to save, or an error that names the first wrong one. */
export const approvedSettings = (name: PolicyName, settings: PolicySettings, actorUserId: number): PolicySettings => {
  const { data, error } = SCHEMAS[name].safeParse(settings);
  if (error) {
    const [issue] = error.issues;
    const field = issue?.path.join('.');
    throw new InvalidRequestError(`${field ? `${field}: ` : ''}${issue?.message ?? 'Invalid settings.'}`, {
      reason: 'POLICY_SETTINGS_INVALID',
    });
  }
  if (name !== 'pawn') return data;
  const terms = Object.fromEntries(Object.entries(data).filter(([field]) => !LEGAL_FIELDS.has(field)));
  // Who approved it comes from the session, never from the request.
  return isLegalApproval(name, data)
    ? { ...terms, legalReference: data.legalReference, legalApprovedBy: actorUserId }
    : terms;
};
