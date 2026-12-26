import { memberTier } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { checkInReward, nextCheckIn, spinReference } from '../../../../domain/missions/daily-games.policy.js';
import { memberBalances } from '../../../../domain/points/member-balances.js';
import { MISSIONS, missionReference } from '../../../../domain/missions/mission.policy.js';
import { pendingPoints } from '../../../../domain/points/order-points.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../ports/coupon.repository.interface.js';
import { type IMissionRecords, MISSION_RECORDS } from '../../../missions/ports/mission-records.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/ports/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/ports/purchase-records.interface.js';
import { GetMyPromotionsQuery, type IMyPromotionsView } from './get-my-promotions.query.js';

@QueryHandler(GetMyPromotionsQuery)
export class GetMyPromotionsHandler implements IQueryHandler<GetMyPromotionsQuery> {
  constructor(
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(PURCHASE_RECORDS) private readonly purchases: IPurchaseRecords,
    @Inject(MISSION_RECORDS) private readonly missions: IMissionRecords,
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
  ) {}

  async execute({ userId }: GetMyPromotionsQuery): Promise<IMyPromotionsView> {
    const now = new Date();
    const references = [spinReference(userId, now), ...MISSIONS.map(({ key }) => missionReference(key, userId))];
    const [totals, policy, purchases, last, taken, done, drops] = await Promise.all([
      this.ledger.totals(userId),
      this.purchases.findPointsPolicy(),
      this.purchases.listUnrewarded(userId),
      this.ledger.lastCheckIn(userId),
      this.ledger.listExisting(references),
      this.missions.listDone(userId),
      this.coupons.listDrops(now),
    ]);
    const saved = await this.coupons.listClaimed(
      userId,
      drops.map(({ coupon }) => coupon.props.id),
    );
    const { available, lifetime, tier, nextTier } = memberBalances(totals);
    const pending = purchases.flatMap((purchase) => pendingPoints(purchase, policy, now) ?? []);
    const next = nextCheckIn(last, now);
    const streak = next ? next.streak - 1 : (last?.streak ?? 0);
    return {
      member: {
        available,
        lifetime,
        tier,
        nextTier,
        rank: memberTier(lifetime).benefit,
        pending: { orders: pending.length, points: pending.reduce((sum, { points }) => sum + points, 0) },
      },
      checkIn: { doneToday: next === null, streak, nextReward: checkInReward(streak + 1) },
      spunToday: taken.has(spinReference(userId, now)),
      missions: MISSIONS.map(({ key }) => ({
        key,
        claimed: taken.has(missionReference(key, userId)),
        ready: done.has(key),
      })),
      saved: drops
        .filter(({ coupon }) => saved.has(coupon.props.id))
        .map(({ coupon: { props } }) => ({ couponId: props.id, code: props.code })),
    };
  }
}
