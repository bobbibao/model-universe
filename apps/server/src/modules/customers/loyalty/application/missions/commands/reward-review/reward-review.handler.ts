import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { reviewEntry } from '../../../../domain/missions/bonus-points.policy.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/ports/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/ports/purchase-records.interface.js';
import { PointRecorder } from '../../../points/services/point.recorder.js';
import { type IReviewReward, RewardReviewCommand } from './reward-review.command.js';

@CommandHandler(RewardReviewCommand)
export class RewardReviewHandler implements ICommandHandler<RewardReviewCommand> {
  constructor(
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    private readonly recorder: PointRecorder,
  ) {}

  async execute({ userId, review, transaction }: RewardReviewCommand): Promise<IReviewReward> {
    await this.ledger.lockMember(userId, transaction);
    const policy = await this.records.findPointsPolicy(transaction);
    const entry = reviewEntry(userId, review, policy?.version ?? 1);
    await this.recorder.record(entry, { source: 'review', entityId: review.reviewId }, transaction);
    return { points: entry.balanceDelta, balance: await this.ledger.availablePoints(userId, transaction) };
  }
}
