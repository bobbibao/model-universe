import { Command } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IReviewForPoints } from '../../../../domain/missions/bonus-points.policy.js';

export interface IReviewReward {
  readonly points: number;
  /** The points the member can spend now. */
  readonly balance: number;
}

/** Points for a new review, in the transaction that saves it. Safe to repeat. */
export class RewardReviewCommand extends Command<IReviewReward> {
  constructor(
    readonly userId: number,
    readonly review: IReviewForPoints,
    readonly transaction: ITransaction,
  ) {
    super();
  }
}
