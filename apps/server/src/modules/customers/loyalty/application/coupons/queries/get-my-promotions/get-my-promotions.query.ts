import type { IRankBenefit } from '@mu/domain';
import { Query } from '@nestjs/cqrs';
import type { checkInReward } from '../../../../domain/points/daily-games.policy.js';
import type { IMemberBalances } from '../../../../domain/points/member-balances.js';
import type { Mission } from '../../../../domain/points/mission.policy.js';

export interface IMyPromotionsView {
  readonly member: Pick<IMemberBalances, 'available' | 'lifetime' | 'tier' | 'nextTier'> & {
    /** What the tier takes off on top of a main voucher. */
    readonly rank: IRankBenefit | null;
    /** From orders that are not completed yet. */
    readonly pending: { readonly orders: number; readonly points: number };
  };
  readonly checkIn: {
    readonly doneToday: boolean;
    /** Days without a missed one. */
    readonly streak: number;
    readonly nextReward: ReturnType<typeof checkInReward>;
  };
  readonly spunToday: boolean;
  /** `ready`: done, so its points can be taken unless they were already. */
  readonly missions: readonly { readonly key: Mission; readonly claimed: boolean; readonly ready: boolean }[];
  readonly referral: {
    /** For friends who sign up. */
    readonly code: string;
    /** Whom I got points for, and how many. */
    readonly friends: number;
    readonly points: number;
    /** I am new and entered no code yet. */
    readonly canEnterCode: boolean;
  };
  /** The vouchers of the page I saved, with their codes. */
  readonly saved: readonly { readonly couponId: number; readonly code: string }[];
}

/** What the promotions page adds for a signed-in member. */
export class GetMyPromotionsQuery extends Query<IMyPromotionsView> {
  constructor(readonly userId: number) {
    super();
  }
}
