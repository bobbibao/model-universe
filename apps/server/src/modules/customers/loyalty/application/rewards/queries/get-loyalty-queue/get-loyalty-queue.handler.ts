import { purchaseReferences, websiteOrderIds } from '../../../../domain/rewards/claim.entity.js';
import { earnedPoints } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { MediaFacade } from '../../../../../../catalog/media/index.js';
import { IdentityFacade } from '../../../../../identity/index.js';
import { pointsCutoff, pointsDate, returnControlDays } from '../../../../domain/points/order-points.policy.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../claim.repository.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/purchase-records.interface.js';
import { type IRewardRepository, REWARD_REPOSITORY } from '../../reward.repository.interface.js';
import { GetLoyaltyQueueQuery, type ILoyaltyQueueView } from './get-loyalty-queue.query.js';

const MAX_HOLDS = 50;

@QueryHandler(GetLoyaltyQueueQuery)
export class GetLoyaltyQueueHandler implements IQueryHandler<GetLoyaltyQueueQuery> {
  constructor(
    @Inject(PURCHASE_RECORDS) private readonly purchases: IPurchaseRecords,
    @Inject(REWARD_REPOSITORY) private readonly rewards: IRewardRepository,
    @Inject(CLAIM_REPOSITORY) private readonly claims: IClaimRepository,
    private readonly media: MediaFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async execute(): Promise<ILoyaltyQueueView> {
    const [holds, open, submitted, repeatedEvidence] = await Promise.all([
      this.findHolds(),
      this.rewards.listOpenGifts(),
      this.claims.listAll(),
      this.media.repeatedEvidence('loyalty_claim'),
    ]);
    const claims = submitted.map(({ props }) => props);
    const gifts = open.map(({ props }) => props);
    const people = await this.identity.contactsOf([...claims, ...gifts, ...holds.orders].map(({ userId }) => userId));
    const customers = Object.fromEntries(
      [...people].map(([id, { name, email, phone }]) => [id, { id, name, email, phone }]),
    );
    const recordedOrders = await this.purchases.existingOrderIds(websiteOrderIds(claims.flatMap(purchaseReferences)));
    return { recordedOrders, repeatedEvidence, holds, claims, gifts, customers };
  }

  private async findHolds(): Promise<ILoyaltyQueueView['holds']> {
    const policy = await this.purchases.findPointsPolicy();
    if (!policy) return { returnControlDays: null, orders: [] };
    const days = returnControlDays(policy.settings);
    const held = await this.purchases.listHeld(policy.firstApprovedAt, pointsCutoff(days, new Date()), MAX_HOLDS);
    return {
      returnControlDays: days,
      orders: held.map(({ orderId, customerUserId, paidVnd, deliveredAt }) => ({
        orderId,
        userId: customerUserId,
        points: earnedPoints(paidVnd),
        creditsAt: pointsDate(deliveredAt, days),
      })),
    };
  }
}
