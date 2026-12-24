/**
 * Splits a whole-VND amount over parcels in proportion to their goods value (largest remainder, ties to the earlier
 * parcel), so that the parts always add up. Unlike `allocateVnd` the amount may be larger than the goods: the cash a
 * courier collects includes the fee.
 */
export const splitVnd = (totalVnd: number, weights: readonly number[]): number[] => {
  if (
    !Number.isSafeInteger(totalVnd) ||
    totalVnd < 0 ||
    !weights.length ||
    weights.some((weight) => !Number.isSafeInteger(weight) || weight < 0)
  )
    throw new Error('Invalid whole-VND split.');
  const sum = weights.reduce((total, weight) => total + BigInt(weight), 0n);
  // Nothing to weigh by: everything on the first parcel.
  if (sum === 0n) return weights.map((_, index) => (index === 0 ? totalVnd : 0));
  const shares = weights.map((weight, index) => {
    const numerator = BigInt(totalVnd) * BigInt(weight);
    return { index, amountVnd: Number(numerator / sum), remainder: numerator % sum };
  });
  let left = totalVnd - shares.reduce((total, { amountVnd }) => total + amountVnd, 0);
  for (const share of shares.toSorted((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  ))
    if (left-- > 0) share.amountVnd++;
  return shares.map(({ amountVnd }) => amountVnd);
};
