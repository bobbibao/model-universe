// Shows the points-earned card (PointsReward, mounted in the store layout) from anywhere in the storefront, e.g.
// after a review. The points and balance always come from the server response. Kept free of React and next-intl so
// plain modules (the assistant's action runner) can call it.
export interface PointsEarned {
  points: number;
  // The available balance after the award; the card counts up to it when given.
  balance?: number;
  title?: string;
}

export const POINTS_EARNED_EVENT = 'store:points-earned';

export const celebratePoints = (detail: PointsEarned) => {
  if (typeof window !== 'undefined' && detail.points > 0)
    window.dispatchEvent(new CustomEvent(POINTS_EARNED_EVENT, { detail }));
};
