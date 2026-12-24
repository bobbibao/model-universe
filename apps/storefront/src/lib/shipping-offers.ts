export interface IFreeshipTier {
  readonly code: string;
  readonly minOrderVnd: number;
  readonly maxShippingVnd: number;
}

// Same tiers as apps/web-ecommerce/src/shared/promotions.ts until the promotions API ships.
export const FREESHIP_TIERS: readonly IFreeshipTier[] = [
  { code: 'FREESHIP30', minOrderVnd: 500_000, maxShippingVnd: 30_000 },
  { code: 'FREESHIP50', minOrderVnd: 2_000_000, maxShippingVnd: 50_000 },
] as const;
