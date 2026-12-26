export interface IFreeShippingTier {
  readonly code: string;
  /** Of the goods. */
  readonly minOrderVnd: number;
  /** What the shop pays of the delivery at most. */
  readonly maxShippingVnd: number;
}

const FIRST_TIER: IFreeShippingTier = { code: 'FREESHIP30', minOrderVnd: 500_000, maxShippingVnd: 30_000 };

/** The codes everybody may use, the lowest first. An admin can change or stop them. */
export const FREE_SHIPPING_TIERS: readonly IFreeShippingTier[] = [
  FIRST_TIER,
  { code: 'FREESHIP50', minOrderVnd: 2_000_000, maxShippingVnd: 50_000 },
];

/** The best code for this amount; the first one for who is below it. */
export const freeShippingTierFor = (orderVnd: number): IFreeShippingTier =>
  FREE_SHIPPING_TIERS.findLast(({ minOrderVnd }) => orderVnd >= minOrderVnd) ?? FIRST_TIER;
