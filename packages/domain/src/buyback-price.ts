import { roundedRatio } from './rounding.js';

const MIN_MARGIN_VND = 100_000;
const TOP_MARGIN_BASIS_POINTS = 1700;
/** The steps at 500,001 and 1,150,001 VND are the owner's choice. */
const MARGIN_TIERS = [
  { maxPriceVnd: 500_000, basisPoints: 3000 },
  { maxPriceVnd: 1_150_000, basisPoints: 2000 },
] as const;

/** Of the price the shop sells a unit for: the most it pays for one. */
export const HIGHEST_BUYBACK_PERCENT = (10_000 - TOP_MARGIN_BASIS_POINTS) / 100;

export interface IBuybackMargin {
  /** The share of the selling price; a cheap unit keeps more. */
  readonly basisPoints: number;
  readonly marginVnd: number;
}

/** What the shop keeps of the price it sells a unit for. */
export const buybackMarginOf = (sellingPriceVnd: number): IBuybackMargin => {
  const tier = MARGIN_TIERS.find(({ maxPriceVnd }) => sellingPriceVnd <= maxPriceVnd);
  const basisPoints = tier?.basisPoints ?? TOP_MARGIN_BASIS_POINTS;
  return { basisPoints, marginVnd: Math.max(MIN_MARGIN_VND, roundedRatio(sellingPriceVnd * basisPoints, 10_000)) };
};

/** What the shop pays for a unit it sells for S: 2,075,000 VND for 2,500,000 VND. */
export const buybackPriceVnd = (sellingPriceVnd: number): number =>
  sellingPriceVnd - buybackMarginOf(sellingPriceVnd).marginVnd;

export interface IResaleCandidate {
  readonly sellingPriceVnd: number;
  readonly marginVnd: number;
}

/** The lowest selling price of each margin step for which the shop pays exactly this, a proposal for staff. */
export const resaleCandidates = (buybackVnd: number): IResaleCandidate[] => {
  const steps = [...MARGIN_TIERS, { maxPriceVnd: Infinity, basisPoints: TOP_MARGIN_BASIS_POINTS }];
  return steps.flatMap(({ maxPriceVnd, basisPoints }, index) => {
    const abovePriceVnd = steps[index - 1]?.maxPriceVnd ?? 0;
    const nearVnd = Math.floor((buybackVnd * 10_000) / (10_000 - basisPoints));
    const guesses = [buybackVnd + MIN_MARGIN_VND, ...[-2, -1, 0, 1, 2].map((delta) => nearVnd + delta)].filter(
      (priceVnd) => priceVnd > abovePriceVnd && priceVnd <= maxPriceVnd && buybackPriceVnd(priceVnd) === buybackVnd,
    );
    if (!guesses.length) return [];
    const sellingPriceVnd = Math.min(...guesses);
    return { sellingPriceVnd, marginVnd: sellingPriceVnd - buybackVnd };
  });
};
