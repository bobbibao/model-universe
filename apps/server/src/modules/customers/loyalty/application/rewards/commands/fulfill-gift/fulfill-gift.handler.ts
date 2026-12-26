import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { StockFacade } from '../../../../../../catalog/inventory/index.js';
import type { IRedemption } from '../../../../domain/rewards/redemption.entity.js';
import { type IRewardRepository, REWARD_REPOSITORY } from '../../ports/reward.repository.interface.js';
import { FulfillGiftCommand } from './fulfill-gift.command.js';

@CommandHandler(FulfillGiftCommand)
export class FulfillGiftHandler implements ICommandHandler<FulfillGiftCommand> {
  constructor(
    @Inject(REWARD_REPOSITORY) private readonly rewards: IRewardRepository,
    private readonly stock: StockFacade,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ redemptionId, staffUserId, fulfillmentReference }: FulfillGiftCommand): Promise<IRedemption> {
    return this.unitOfWork.run(async (transaction) => {
      const redemption = await this.rewards.lockRedemption(redemptionId, transaction);
      if (!redemption) throw new NotFoundError('The gift was not found.');
      if (!redemption.fulfill(fulfillmentReference, staffUserId, new Date())) return redemption.props;
      const { giftProductId } = redemption.props;
      if (giftProductId !== null) await this.stock.recordSold([{ productId: giftProductId, quantity: 1 }], transaction);
      await this.rewards.saveRedemption(redemption, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.fulfillGift',
          entityType: 'loyalty_redemption',
          entityId: redemptionId,
          details: { giftProductId, fulfillmentReference },
        },
        transaction,
      );
      return redemption.props;
    });
  }
}
