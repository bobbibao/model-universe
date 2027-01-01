import type { ILedgerEntry } from '../../../domain/points/ledger-entry.js';
import type { IRedemption } from '../../../domain/rewards/redemption.entity.js';

/** What the member sees: not which member of staff did it. */
export type MemberRewardView = Omit<IRedemption, 'fulfilledByUserId'>;
export type MemberLedgerView = Omit<ILedgerEntry, 'actorUserId'>;

export const toMemberReward = (redemption: IRedemption): MemberRewardView => ({
  id: redemption.id,
  userId: redemption.userId,
  requestKey: redemption.requestKey,
  rewardKey: redemption.rewardKey,
  pointsCost: redemption.pointsCost,
  rewardSnapshot: redemption.rewardSnapshot,
  couponId: redemption.couponId,
  giftProductId: redemption.giftProductId,
  status: redemption.status,
  shipping: redemption.shipping,
  fulfillmentReference: redemption.fulfillmentReference,
  fulfilledAt: redemption.fulfilledAt,
  createdAt: redemption.createdAt,
});

export const toMemberLedger = (entry: ILedgerEntry): MemberLedgerView => ({
  id: entry.id,
  userId: entry.userId,
  sourceReference: entry.sourceReference,
  kind: entry.kind,
  balanceDelta: entry.balanceDelta,
  lifetimeDelta: entry.lifetimeDelta,
  usedDelta: entry.usedDelta,
  policyVersion: entry.policyVersion,
  reason: entry.reason,
  details: entry.details,
  createdAt: entry.createdAt,
});
