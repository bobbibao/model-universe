import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { profileEntry } from '../../../../domain/missions/bonus-points.policy.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/ports/purchase-records.interface.js';
import { PointRecorder } from '../../../points/services/point.recorder.js';
import { RewardProfileCommand } from './reward-profile.command.js';

@CommandHandler(RewardProfileCommand)
export class RewardProfileHandler implements ICommandHandler<RewardProfileCommand> {
  constructor(
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    private readonly recorder: PointRecorder,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ userId }: RewardProfileCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const policy = await this.records.findPointsPolicy(transaction);
      const entry = profileEntry(userId, policy?.version ?? 1);
      await this.recorder.record(entry, { source: 'profile', entityId: userId }, transaction);
    });
  }
}
