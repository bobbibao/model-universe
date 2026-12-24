import { roundedRatio } from './rounding.js';

const MIN_MARGIN_VND = 100_000;
const TOP_MARGIN_BASIS_POINTS = 1700;
/** The steps at 500,001 and 1,150,001 VND are the owner's choice. */
const MARGIN_TIERS = [
  { maxPriceVnd: 500_000, basisPoints: 3000 },
  { maxPriceVnd: 1_150_000, basisPoints: 2000 },
] as const;

const marginVnd = (sellingPriceVnd: number): number => {
  const tier = MARGIN_TIERS.find(({ maxPriceVnd }) => sellingPriceVnd <= maxPriceVnd);
  const basisPoints = tier?.basisPoints ?? TOP_MARGIN_BASIS_POINTS;
  return Math.max(MIN_MARGIN_VND, roundedRatio(sellingPriceVnd * basisPoints, 10_000));
};

/** What the shop pays for a unit it sells for S: 2,075,000 VND for 2,500,000 VND. */
export const buybackPriceVnd = (sellingPriceVnd: number): number => sellingPriceVnd - marginVnd(sellingPriceVnd);
