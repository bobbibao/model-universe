import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import type { IGift } from '../../../domain/gift.policy.js';
import { GIFT_REPOSITORY, type IGiftRepository } from '../../ports/gift.repository.interface.js';
import { assertProducts } from '../../services/assert-products.js';
import { ChangeOrderGiftCommand } from './change-order-gift.command.js';

@CommandHandler(ChangeOrderGiftCommand)
export class ChangeOrderGiftHandler implements ICommandHandler<ChangeOrderGiftCommand> {
  constructor(
    @Inject(GIFT_REPOSITORY) private readonly gifts: IGiftRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly products: ProductsFacade,
  ) {}

  execute({ giftId, staffUserId, terms }: ChangeOrderGiftCommand): Promise<IGift> {
    return this.unitOfWork.run(async (transaction) => {
      const before = await this.gifts.lock(giftId, transaction);
      if (!before) throw new NotFoundError('The gift was not found.');
      // A product that was deleted meanwhile does not stop a change of the name.
      const added = terms.productIds.filter((id) => !before.productIds.includes(id));
      await assertProducts(this.products, added, transaction);
      await this.gifts.change(giftId, terms, transaction);
      const after = { ...before, ...terms };
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'gifts.change',
          entityType: 'gift',
          entityId: giftId,
          details: { before, after },
        },
        transaction,
      );
      return after;
    });
  }
}
