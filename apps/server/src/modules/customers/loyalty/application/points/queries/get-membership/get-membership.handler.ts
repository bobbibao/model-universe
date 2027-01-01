import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProductsFacade } from '../../../../../../catalog/products/index.js';
import { memberBalances, TIERS } from '../../../../domain/points/member-balances.js';
import { pendingPoints } from '../../../../domain/points/order-points.policy.js';
import { freeShippingVoucher, isGiftAvailable, VOUCHER_REWARDS } from '../../../../domain/rewards/reward.policy.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../../rewards/claim.repository.interface.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../../coupons/coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../purchase-records.interface.js';
import { type IRewardRepository, REWARD_REPOSITORY } from '../../../rewards/reward.repository.interface.js';
import { toMemberClaim } from '../../../rewards/queries/claim.view.js';
import { toMemberLedger, toMemberReward } from '../../../rewards/queries/member-reward.view.js';
import { GetMembershipQuery, type IMembershipView } from './get-membership.query.js';

const HISTORY_LENGTH = 100;
const PENDING_LENGTH = 20;

@QueryHandler(GetMembershipQuery)
export class GetMembershipHandler implements IQueryHandler<GetMembershipQuery> {
  constructor(
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(REWARD_REPOSITORY) private readonly rewards: IRewardRepository,
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(PURCHASE_RECORDS) private readonly purchases: IPurchaseRecords,
    @Inject(CLAIM_REPOSITORY) private readonly claims: IClaimRepository,
    private readonly products: ProductsFacade,
  ) {}

  async execute({ userId }: GetMembershipQuery): Promise<IMembershipView> {
    const [policy, totals, history, redemptions, gifts, purchases, claims, freeShipping] = await Promise.all([
      this.purchases.findPointsPolicy(),
      this.ledger.totals(userId),
      this.ledger.listLatest(userId, HISTORY_LENGTH),
      this.rewards.listRedemptions(userId, HISTORY_LENGTH),
      this.rewards.listActiveGifts(),
      this.purchases.listUnrewarded(userId),
      this.claims.listOf(userId),
      this.rewards.listFreeShipping(),
    ]);
    const [coupons, products] = await Promise.all([
      this.coupons.listRewards(
        userId,
        redemptions.flatMap(({ props }) => props.couponId ?? []),
      ),
      this.products.findSaleItems(gifts.map(({ productId }) => productId)),
    ]);
    const now = new Date();
    return {
      active: policy !== null,
      policyVersion: policy?.version ?? null,
      balances: memberBalances(totals),
      tiers: TIERS,
      pending: purchases.flatMap((purchase) => pendingPoints(purchase, policy, now) ?? []).slice(0, PENDING_LENGTH),
      rewards: [...freeShipping.filter(({ isActive }) => isActive).map(freeShippingVoucher), ...VOUCHER_REWARDS],
      gifts: gifts.map((gift) => ({ ...gift, available: isGiftAvailable(products.get(gift.productId)) })),
      claims: claims.map(({ props }) => toMemberClaim(props)),
      history: history.map(toMemberLedger),
      wallet: redemptions.map(({ props }) => ({
        ...toMemberReward(props),
        coupon: coupons.find(({ id }) => id === props.couponId) ?? null,
      })),
    };
  }
}
