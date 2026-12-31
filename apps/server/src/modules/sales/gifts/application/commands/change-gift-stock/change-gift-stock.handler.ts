import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { IGift } from '../../../domain/gift.policy.js';
import { GIFT_REPOSITORY, type IGiftRepository } from '../../ports/gift.repository.interface.js';
import { ChangeGiftStockCommand } from './change-gift-stock.command.js';

@CommandHandler(ChangeGiftStockCommand)
export class ChangeGiftStockHandler implements ICommandHandler<ChangeGiftStockCommand> {
  constructor(
    @Inject(GIFT_REPOSITORY) private readonly gifts: IGiftRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ giftId, staffUserId, change }: ChangeGiftStockCommand): Promise<IGift> {
    return this.unitOfWork.run(async (transaction) => {
      const before = await this.gifts.lock(giftId, transaction);
      if (!before) throw new NotFoundError('The gift was not found.');
      const after = { ...before, stock: before.stock + change };
      if (after.stock < 0)
        throw new ConflictError(`Only ${before.stock} pieces are left.`, { reason: 'GIFT_STOCK_TOO_LOW' });
      await this.gifts.addStock(giftId, change, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'gifts.changeStock',
          entityType: 'gift',
          entityId: giftId,
          details: { change, before: before.stock, after: after.stock },
        },
        transaction,
      );
      return after;
    });
  }
}
