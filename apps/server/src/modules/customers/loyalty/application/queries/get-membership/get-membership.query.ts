import { Query } from '@nestjs/cqrs';
import type { IMemberBalances } from '../../../domain/member-balances.js';
import type { IPendingPoints } from '../../../domain/order-points.policy.js';
import type { IVoucherReward } from '../../../domain/reward.policy.js';
import type { IRewardCoupon } from '../../ports/coupon.repository.interface.js';
import type { IGift } from '../../ports/reward.repository.interface.js';
import type { MemberClaimView } from '../claim.view.js';
import type { MemberLedgerView, MemberRewardView } from '../member-reward.view.js';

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
