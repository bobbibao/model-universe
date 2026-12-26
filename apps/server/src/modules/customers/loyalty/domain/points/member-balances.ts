import { MEMBER_TIERS, memberTier, type MemberTierName } from '@mu/domain';

export interface ILedgerTotals {
  readonly balance: number;
  readonly lifetime: number;
  readonly used: number;
}

interface ITierView {
  readonly name: MemberTierName;
  readonly points: number;
}

export interface IMemberBalances {
  readonly available: number;
  /** Points the member spent before a refund took them back. */
  readonly debt: number;
  readonly lifetime: number;
  readonly used: number;
  readonly tier: ITierView;
  readonly nextTier: ITierView | null;
}

const tierView = ({ name, points }: ITierView): ITierView => ({ name, points });
export const TIERS: readonly ITierView[] = MEMBER_TIERS.map(tierView);

export const memberBalances = ({ balance, lifetime, used }: ILedgerTotals): IMemberBalances => ({
  available: Math.max(0, balance),
  debt: Math.max(0, -balance),
  lifetime: Math.max(0, lifetime),
  used: Math.max(0, used),
  tier: tierView(memberTier(lifetime)),
  nextTier: TIERS.find(({ points }) => points > Math.max(0, lifetime)) ?? null,
});
