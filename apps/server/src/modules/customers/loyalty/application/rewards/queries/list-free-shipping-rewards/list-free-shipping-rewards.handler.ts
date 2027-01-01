import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IFreeShippingReward } from '../../../../domain/rewards/reward.policy.js';
import { type IRewardRepository, REWARD_REPOSITORY } from '../../reward.repository.interface.js';
import { ListFreeShippingRewardsQuery } from './list-free-shipping-rewards.query.js';

@QueryHandler(ListFreeShippingRewardsQuery)
export class ListFreeShippingRewardsHandler implements IQueryHandler<ListFreeShippingRewardsQuery> {
  constructor(@Inject(REWARD_REPOSITORY) private readonly rewards: IRewardRepository) {}

  execute(): Promise<IFreeShippingReward[]> {
    return this.rewards.listFreeShipping();
  }
}
