export interface IFreeshipTier {
  readonly code: string;
  readonly minOrderVnd: number;
  readonly maxShippingVnd: number;
}

// Same tiers as apps/web-ecommerce/src/shared/promotions.ts until the promotions API ships.
const FIRST_TIER: IFreeshipTier = { code: 'FREESHIP30', minOrderVnd: 500_000, maxShippingVnd: 30_000 };
export const FREESHIP_TIERS: readonly IFreeshipTier[] = [
  FIRST_TIER,
  { code: 'FREESHIP50', minOrderVnd: 2_000_000, maxShippingVnd: 50_000 },
];

/** The best code for this amount; the first one for who is below it. */
export const freeshipTierFor = (orderVnd: number): IFreeshipTier =>
  FREESHIP_TIERS.findLast(({ minOrderVnd }) => orderVnd >= minOrderVnd) ?? FIRST_TIER;
