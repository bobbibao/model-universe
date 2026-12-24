import { earnedPoints, type MemberTierName, VOUCHER_RULE_VERSION } from '@mu/domain';
import type { INewLedgerEntry, IOrderLedgerEntry } from './ledger-entry.js';

const DAY_MS = 86_400_000;
/** How long a customer may ask for a return; points never come earlier unless the approved policy says so. */
const RETURN_WINDOW_DAYS = 30;

/**
 * Orders rewarded under the rules of October 2026 earned more in a higher tier, in basis points. They keep that rule
 * when a refund changes their points.
 */
const LEGACY_MULTIPLIERS_BPS: Readonly<Record<string, number>> = {
  MEMBER: 10_000,
  BRONZE: 11_000,
  SILVER: 12_000,
  GOLD: 13_000,
  PLATINUM: 15_000,
  EMERALD: 17_500,
  DIAMOND: 20_000,
};
const legacyEarnedPoints = (paidVnd: number, tier: string): number =>
  Math.floor((earnedPoints(paidVnd) * (LEGACY_MULTIPLIERS_BPS[tier] ?? 10_000)) / 10_000);

/** The days of an approved policy; one from before the setting existed waits for the whole return window. */
export const returnControlDays = ({ returnControlDays: days }: Readonly<Record<string, unknown>>): number =>
  typeof days === 'number' && Number.isInteger(days) && days >= 0 && days <= RETURN_WINDOW_DAYS
    ? days
    : RETURN_WINDOW_DAYS;

/** Orders delivered until this moment have passed their days of return control. */
export const pointsCutoff = (days: number, now: Date): Date => new Date(now.getTime() - days * DAY_MS);

/** When an order delivered then gets its points. */
export const pointsDate = (deliveredAt: Date, days: number): Date => new Date(deliveredAt.getTime() + days * DAY_MS);

export interface IPurchase {
  readonly orderId: number;
  readonly customerUserId: number;
  /** Delivered and paid in full. */
  readonly isCompleted: boolean;
  readonly deliveredAt: Date;
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  /** Goods money given back so far. */
  readonly refundedVnd: number;
  /** A return that is not settled yet. */
  readonly isDisputed: boolean;
}

export interface IPointsRule {
  readonly returnControlDays: number;
  readonly policyVersion: number;
}

/** An admin rewards an order from before the policy. */
export interface ICatchUp {
  readonly staffUserId: number;
  readonly reason: string;
}

/** An order of a member that has no points yet. */
export interface IUnrewardedPurchase {
  readonly orderId: number;
  readonly status: 'PROCESSING' | 'SHIPPED' | 'DELIVERED';
  readonly paymentStatus: 'PENDING' | 'PAID';
  readonly createdAt: Date;
  readonly deliveredAt: Date;
  /** Goods money after the discount. */
  readonly paidVnd: number;
}

export interface IPendingPoints extends Pick<IUnrewardedPurchase, 'orderId' | 'paymentStatus' | 'createdAt'> {
  readonly status: IUnrewardedPurchase['status'] | 'RETURN_CONTROL';
  /** `null` until the order is completed. */
  readonly creditsAt: Date | null;
  readonly points: number;
}

/**
 * What the member still waits for. A completed order past its days of return control does not wait: a return is open,
 * or it is older than the first policy.
 */
export const pendingPoints = (
  { orderId, status, paymentStatus, createdAt, deliveredAt, paidVnd }: IUnrewardedPurchase,
  policy: { readonly settings: Readonly<Record<string, unknown>>; readonly firstApprovedAt: Date } | null,
  now: Date,
): IPendingPoints | null => {
  const points = earnedPoints(paidVnd);
  if (status !== 'DELIVERED' || paymentStatus !== 'PAID')
    return { orderId, status, paymentStatus, createdAt, creditsAt: null, points };
  if (!policy || deliveredAt < policy.firstApprovedAt) return null;
  const creditsAt = pointsDate(deliveredAt, returnControlDays(policy.settings));
  return creditsAt > now ? { orderId, status: 'RETURN_CONTROL', paymentStatus, createdAt, creditsAt, points } : null;
};

/**
 * What the ledger lacks for this order: one point per whole 40,000 VND of goods money the shop kept, first when the
 * days of return control have passed, then again after every refund. `null` when nothing changes.
 */
export const orderPointsEntry = (
  purchase: IPurchase,
  entries: readonly IOrderLedgerEntry[],
  tier: MemberTierName,
  rule: IPointsRule,
  now: Date,
  catchUp: ICatchUp | null = null,
): INewLedgerEntry | null => {
  const { orderId, customerUserId, isCompleted, deliveredAt, isDisputed } = purchase;
  if (!isCompleted) return null;
  const source = `order:${orderId}`;
  const first = entries.find(({ sourceReference }) => sourceReference === source);
  if (!first && (isDisputed || deliveredAt > pointsCutoff(rule.returnControlDays, now))) return null;

  const legacyTier =
    first && typeof first.details.tier === 'string' && first.details.ruleVersion !== VOUCHER_RULE_VERSION
      ? first.details.tier
      : null;
  const eligibleVnd = Math.max(0, purchase.subtotalVnd - purchase.discountVnd - purchase.refundedVnd);
  const owed = legacyTier === null ? earnedPoints(eligibleVnd) : legacyEarnedPoints(eligibleVnd, legacyTier);
  const points = owed - entries.reduce((sum, { lifetimeDelta }) => sum + lifetimeDelta, 0);
  if (first && points === 0) return null;
  return {
    userId: customerUserId,
    actorUserId: catchUp?.staffUserId ?? customerUserId,
    sourceReference: first ? `${source}:net:${eligibleVnd}` : source,
    kind: first ? 'reverse' : 'earn',
    balanceDelta: points,
    lifetimeDelta: points,
    usedDelta: 0,
    policyVersion: rule.policyVersion,
    reason: first
      ? 'Verified cumulative merchandise refunds recalculated eligible points.'
      : catchUp
        ? 'Paid delivered purchase completed before the loyalty policy was approved (admin catch-up).'
        : 'Tích điểm mua hàng thành công cho đơn đã hoàn tất.',
    details: {
      orderId,
      eligibleVnd,
      tier: legacyTier ?? tier,
      ruleVersion: legacyTier === null ? VOUCHER_RULE_VERSION : 'marketplace_v1',
      ...(catchUp && !first ? { catchUp: catchUp.reason } : {}),
    },
  };
};
