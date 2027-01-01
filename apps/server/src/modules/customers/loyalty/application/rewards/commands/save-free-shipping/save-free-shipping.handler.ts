import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import type { IFreeShippingReward } from '../../../../domain/rewards/reward.policy.js';
import { type IRewardRepository, REWARD_REPOSITORY } from '../../reward.repository.interface.js';
import { SaveFreeShippingCommand } from './save-free-shipping.command.js';

@CommandHandler(SaveFreeShippingCommand)
export class SaveFreeShippingHandler implements ICommandHandler<SaveFreeShippingCommand> {
  constructor(
    @Inject(REWARD_REPOSITORY) private readonly rewards: IRewardRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ staffUserId, rewards }: SaveFreeShippingCommand): Promise<IFreeShippingReward[]> {
    return this.unitOfWork.run(async (transaction) => {
      const before = await this.rewards.listFreeShipping(transaction);
      await this.rewards.saveFreeShipping(rewards, transaction);
      const after = await this.rewards.listFreeShipping(transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.saveFreeShipping',
          entityType: 'free_shipping_reward',
          entityId: 'points',
          details: { before, after },
        },
        transaction,
      );
      return after;
    });
  }
}
