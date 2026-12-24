import type { INewLedgerEntry } from './ledger-entry.js';

/** Points for a review of a received product: more when it shows the model in photos or video. */
const REVIEW_POINTS = 15;
const REVIEW_WITH_MEDIA_POINTS = 40;
const PROFILE_POINTS = 50;

export const reviewPoints = (hasMedia: boolean): number => (hasMedia ? REVIEW_WITH_MEDIA_POINTS : REVIEW_POINTS);

export interface IReviewForPoints {
  readonly reviewId: number;
  readonly productId: number;
  readonly hasMedia: boolean;
}

type Bonus = Pick<INewLedgerEntry, 'sourceReference' | 'reason' | 'details'> & { readonly points: number };

const bonusEntry = (
  userId: number,
  policyVersion: number,
  { points, sourceReference, reason, details }: Bonus,
): INewLedgerEntry => ({
  userId,
  actorUserId: userId,
  sourceReference,
  kind: 'earn',
  balanceDelta: points,
  lifetimeDelta: points,
  usedDelta: 0,
  policyVersion,
  reason,
  details: { ...details, points },
});

export const reviewEntry = (
  userId: number,
  { reviewId, productId, hasMedia }: IReviewForPoints,
  policyVersion: number,
): INewLedgerEntry => {
  const points = reviewPoints(hasMedia);
  return bonusEntry(userId, policyVersion, {
    points,
    sourceReference: `review:${reviewId}`,
    reason: hasMedia
      ? `Thưởng +${points} điểm cho đánh giá sản phẩm kèm ảnh/video thực tế.`
      : `Thưởng +${points} điểm cho đánh giá sản phẩm đã mua.`,
    details: { reviewId, productId, hasMedia, action: 'review_reward' },
  });
};

/** Once per member, for a profile with a name, phone and address. */
export const profileEntry = (userId: number, policyVersion: number): INewLedgerEntry =>
  bonusEntry(userId, policyVersion, {
    points: PROFILE_POINTS,
    sourceReference: `profile_completion:${userId}`,
    reason: `Thưởng +${PROFILE_POINTS} điểm cho việc hoàn thiện đầy đủ thông tin hồ sơ cá nhân.`,
    details: { action: 'profile_completion' },
  });
