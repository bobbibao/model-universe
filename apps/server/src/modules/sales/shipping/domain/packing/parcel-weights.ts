import type { ICarton } from './geometry.js';
import type { ICarrierParcelRule } from './packing-config.js';

export interface IParcelWeights {
  readonly actualWeightGram: number;
  readonly volumetricWeightGram: number;
  readonly billableWeightGram: number;
}

/**
 * What the carrier charges for: the larger of the real weight (goods + carton) and the volumetric weight of the outer
 * carton (L×W×H cm³ / divisor kg, in grams, rounded up).
 */
export const parcelWeights = (carton: ICarton, contentsGram: number, divisor: number): IParcelWeights => {
  const actualWeightGram = contentsGram + carton.tareWeightGram;
  const volumetricWeightGram = Math.ceil(
    (carton.outerLengthCm * carton.outerWidthCm * carton.outerHeightCm * 1000) / divisor,
  );
  return {
    actualWeightGram,
    volumetricWeightGram,
    billableWeightGram: Math.max(actualWeightGram, volumetricWeightGram),
  };
};

/** Why the carrier would refuse this parcel, or null when it is within its limits. */
export const carrierLimitProblem = (carton: ICarton, actualWeightGram: number, rule: ICarrierParcelRule) => {
  const sides = [carton.outerLengthCm, carton.outerWidthCm, carton.outerHeightCm];
  if (actualWeightGram > rule.maxWeightGram) return 'OVER_WEIGHT' as const;
  if (Math.max(...sides) > rule.maxSideCm) return 'OVER_SIDE' as const;
  if (sides.reduce((sum, side) => sum + side, 0) > rule.maxSumCm) return 'OVER_SIZE_SUM' as const;
  return null;
};
