export interface IFreeShippingTier {
  readonly code: string;
  /** Of the goods. */
  readonly minOrderVnd: number;
  /** What the shop pays of the delivery at most. */
  readonly maxShippingVnd: number;
}

/**
 * The code everybody has until an admin changes or stops it. More than this is won, paid with points or part of a sale
 * (owner, 2027-01-02).
 */
export const DEFAULT_FREE_SHIPPING: IFreeShippingTier = {
  code: 'FREESHIP10',
  minOrderVnd: 500_000,
  maxShippingVnd: 10_000,
};

/** The code that pays the most for this amount; for who is below all of them the one that is closest. */
export const freeShippingFor = (
  tiers: readonly IFreeShippingTier[],
  orderVnd: number,
): IFreeShippingTier | undefined => {
  const [nearest] = tiers.toSorted((a, b) => a.minOrderVnd - b.minOrderVnd || b.maxShippingVnd - a.maxShippingVnd);
  return (
    tiers
      .filter(({ minOrderVnd }) => orderVnd >= minOrderVnd)
      .toSorted((a, b) => b.maxShippingVnd - a.maxShippingVnd)[0] ?? nearest
  );
};

/** The next code that pays more than the amount has already. */
export const nextFreeShipping = (
  tiers: readonly IFreeShippingTier[],
  orderVnd: number,
): IFreeShippingTier | undefined => {
  const reached = freeShippingFor(tiers, orderVnd);
  const hasOne = reached !== undefined && orderVnd >= reached.minOrderVnd;
  return tiers
    .filter(
      ({ minOrderVnd, maxShippingVnd }) =>
        minOrderVnd > orderVnd && (!hasOne || maxShippingVnd > reached.maxShippingVnd),
    )
    .toSorted((a, b) => a.minOrderVnd - b.minOrderVnd)[0];
};
