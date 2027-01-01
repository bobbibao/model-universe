import { Query } from '@nestjs/cqrs';
import type { IFreeShippingReward } from '../../../../domain/rewards/reward.policy.js';

/** Free shipping for points as an admin manages it, also what is switched off. */
export class ListFreeShippingRewardsQuery extends Query<IFreeShippingReward[]> {}
