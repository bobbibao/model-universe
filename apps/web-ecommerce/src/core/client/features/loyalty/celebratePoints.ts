// Shows the reward celebration (RewardCelebrationHost in PointsReward.tsx, mounted in the store layout) from anywhere in
// the storefront: points from a review, a check-in, a mission or the lucky wheel, and voucher codes saved or won. The
// points, balance and codes always come from the server response. Kept free of React and next-intl so plain modules
// (the assistant's action runner) can call it.
export interface RewardVoucher {
  code: string;
  // What the code gives, e.g. "Giảm 5%" or "Freeship 30K".
  label?: string;
}

export interface PointsEarned {
  points?: number;
  // The available balance after the award; the card counts up to it when given.
  balance?: number;
  title?: string;
  // One line under the amount, e.g. where the points came from.
  subtitle?: string;
  voucher?: RewardVoucher;
}

export const POINTS_EARNED_EVENT = 'store:points-earned';

export const celebrateReward = (detail: PointsEarned) => {
  if (typeof window !== 'undefined' && ((detail.points ?? 0) > 0 || detail.voucher?.code))
    window.dispatchEvent(new CustomEvent(POINTS_EARNED_EVENT, { detail }));
};

export const celebratePoints = celebrateReward;
