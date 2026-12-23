/** `numerator / denominator` rounded half up, for whole amounts of at least 0. */
export const roundedRatio = (numerator: number, denominator: number): number =>
  Math.floor((2 * numerator + denominator) / (2 * denominator));
