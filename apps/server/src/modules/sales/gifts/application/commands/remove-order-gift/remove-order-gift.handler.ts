import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { GIFT_REPOSITORY, type IGiftRepository } from '../../ports/gift.repository.interface.js';
import { RemoveOrderGiftCommand } from './remove-order-gift.command.js';

@CommandHandler(RemoveOrderGiftCommand)
export class RemoveOrderGiftHandler implements ICommandHandler<RemoveOrderGiftCommand> {
  constructor(
    @Inject(GIFT_REPOSITORY) private readonly gifts: IGiftRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ giftId, staffUserId }: RemoveOrderGiftCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const before = await this.gifts.lock(giftId, transaction);
      if (!before) throw new NotFoundError('The gift was not found.');
      await this.gifts.remove(giftId, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'gifts.remove',
          entityType: 'gift',
          entityId: giftId,
          details: { before },
        },
        transaction,
      );
    });
  }
}
