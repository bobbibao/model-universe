import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../../../catalog/products/index.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/ports/purchase-records.interface.js';
import { type IGift, type IRewardRepository, REWARD_REPOSITORY } from '../../ports/reward.repository.interface.js';
import { requirePointsPolicy } from '../../../points/services/require-points-policy.js';
import { AddGiftCommand } from './add-gift.command.js';

@CommandHandler(AddGiftCommand)
export class AddGiftHandler implements ICommandHandler<AddGiftCommand> {
  constructor(
    @Inject(REWARD_REPOSITORY) private readonly rewards: IRewardRepository,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    private readonly products: ProductsFacade,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ staffUserId, gift }: AddGiftCommand): Promise<IGift> {
    return this.unitOfWork.run(async (transaction) => {
      const policy = await requirePointsPolicy(this.records, transaction);
      const product = (await this.products.findSaleItems([gift.productId], transaction)).get(gift.productId);
      if (!product?.isSellable || product.partnerId !== null)
        throw new NotFoundError('Choose one of the products the shop itself sells.');
      const added = await this.rewards.addGift(
        { ...gift, createdByUserId: staffUserId, policyVersion: policy.version },
        transaction,
      );
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.addGift',
          entityType: 'loyalty_gift',
          entityId: added.id,
          details: { productId: gift.productId, pointsCost: gift.pointsCost },
        },
        transaction,
      );
      return added;
    });
  }
}
