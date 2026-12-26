import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type { IRedemption } from '../../../../domain/rewards/redemption.entity.js';
import { type IRewardRepository, REWARD_REPOSITORY } from '../../ports/reward.repository.interface.js';
import { RequestGiftDeliveryCommand } from './request-gift-delivery.command.js';

@CommandHandler(RequestGiftDeliveryCommand)
export class RequestGiftDeliveryHandler implements ICommandHandler<RequestGiftDeliveryCommand> {
  constructor(
    @Inject(REWARD_REPOSITORY) private readonly rewards: IRewardRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ redemptionId, userId, recipient }: RequestGiftDeliveryCommand): Promise<IRedemption> {
    return this.unitOfWork.run(async (transaction) => {
      const redemption = await this.rewards.lockRedemption(redemptionId, transaction);
      if (redemption?.props.userId !== userId) throw new NotFoundError('The gift was not found.');
      redemption.requestDelivery(recipient);
      await this.rewards.saveRedemption(redemption, transaction);
      return redemption.props;
    });
  }
}
