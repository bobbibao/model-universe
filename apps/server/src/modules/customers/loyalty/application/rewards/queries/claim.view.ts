import type { IClaim } from '../../../domain/rewards/claim.entity.js';

/** What the member sees: not which admin reviewed it. */
export type MemberClaimView = Omit<IClaim, 'reviewedByUserId'>;

export const toMemberClaim = (claim: IClaim): MemberClaimView => ({
  id: claim.id,
  userId: claim.userId,
  status: claim.status,
  transactionReference: claim.transactionReference,
  transactionDate: claim.transactionDate,
  claimedVnd: claim.claimedVnd,
  productName: claim.productName,
  quantity: claim.quantity,
  channel: claim.channel,
  orderCode: claim.orderCode,
  transferCode: claim.transferCode,
  trackingCode: claim.trackingCode,
  awardedPoints: claim.awardedPoints,
  note: claim.note,
  recognizedVnd: claim.recognizedVnd,
  verifiedReference: claim.verifiedReference,
  reviewReason: claim.reviewReason,
  reviewedAt: claim.reviewedAt,
  createdAt: claim.createdAt,
});
