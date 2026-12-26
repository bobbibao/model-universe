import { Query } from '@nestjs/cqrs';
import type { IMemberBalances } from '../../../../domain/points/member-balances.js';
import type { IPendingPoints } from '../../../../domain/points/order-points.policy.js';
import type { IVoucherReward } from '../../../../domain/rewards/reward.policy.js';
import type { IRewardCoupon } from '../../../coupons/ports/coupon.repository.interface.js';
import type { IGift } from '../../../rewards/ports/reward.repository.interface.js';
import type { MemberClaimView } from '../../../claims/queries/claim.view.js';
import type { MemberLedgerView, MemberRewardView } from '../../../rewards/queries/member-reward.view.js';

export interface IMembershipView {
  /** The owner approved the rules, so points can be spent. */
  readonly active: boolean;
  readonly policyVersion: number | null;
  readonly balances: IMemberBalances;
  readonly tiers: readonly { readonly name: string; readonly points: number }[];
  /** Orders that will still give points. */
  readonly pending: readonly IPendingPoints[];
  readonly rewards: readonly IVoucherReward[];
  readonly gifts: readonly (IGift & { readonly available: boolean })[];
  readonly history: readonly MemberLedgerView[];
  /** For old purchases. */
  readonly claims: readonly MemberClaimView[];
  readonly wallet: readonly (MemberRewardView & { readonly coupon: IRewardCoupon | null })[];
}

/** Everything on the page of a member. */
export class GetMembershipQuery extends Query<IMembershipView> {
  constructor(readonly userId: number) {
    super();
  }
}
