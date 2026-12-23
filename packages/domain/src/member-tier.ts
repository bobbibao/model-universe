// The member's tier follows the points earned over a lifetime, never the balance left to spend.

/** Tops up one main voucher, computed on the same list price (codes MU-RANK01 to MU-RANK06). */
export interface IRankBenefit {
  readonly code: string;
  readonly bps: number;
  readonly capVnd: number;
}

export const MEMBER_TIERS = [
  { name: 'MEMBER', points: 0, benefit: null },
  { name: 'BRONZE', points: 150, benefit: { code: 'MU-RANK01', bps: 50, capVnd: 15_000 } },
  { name: 'SILVER', points: 250, benefit: { code: 'MU-RANK02', bps: 75, capVnd: 25_000 } },
  { name: 'GOLD', points: 500, benefit: { code: 'MU-RANK03', bps: 100, capVnd: 40_000 } },
  { name: 'PLATINUM', points: 1500, benefit: { code: 'MU-RANK04', bps: 125, capVnd: 50_000 } },
  { name: 'EMERALD', points: 3500, benefit: { code: 'MU-RANK05', bps: 150, capVnd: 65_000 } },
  { name: 'DIAMOND', points: 10_000, benefit: { code: 'MU-RANK06', bps: 200, capVnd: 100_000 } },
] as const satisfies readonly {
  readonly name: string;
  readonly points: number;
  readonly benefit: IRankBenefit | null;
}[];

export type MemberTier = (typeof MEMBER_TIERS)[number];
export type MemberTierName = MemberTier['name'];

export const memberTier = (lifetimePoints: number): MemberTier =>
  MEMBER_TIERS.findLast(({ points }) => lifetimePoints >= points) ?? MEMBER_TIERS[0];

export const isTierAtLeast = (tier: MemberTierName, minimum: MemberTierName | null): boolean => {
  const names = MEMBER_TIERS.map(({ name }) => name);
  return minimum === null || names.indexOf(tier) >= names.indexOf(minimum);
};
