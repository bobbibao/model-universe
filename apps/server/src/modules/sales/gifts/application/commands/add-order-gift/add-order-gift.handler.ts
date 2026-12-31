import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import type { IGift } from '../../../domain/gift.policy.js';
import { GIFT_REPOSITORY, type IGiftRepository } from '../../ports/gift.repository.interface.js';
import { assertProducts } from '../../services/assert-products.js';
import { AddOrderGiftCommand } from './add-order-gift.command.js';

@CommandHandler(AddOrderGiftCommand)
export class AddOrderGiftHandler implements ICommandHandler<AddOrderGiftCommand> {
  constructor(
    @Inject(GIFT_REPOSITORY) private readonly gifts: IGiftRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly products: ProductsFacade,
  ) {}

  execute({ staffUserId, terms, stock }: AddOrderGiftCommand): Promise<IGift> {
    return this.unitOfWork.run(async (transaction) => {
      await assertProducts(this.products, terms.productIds, transaction);
      const after = await this.gifts.add(terms, stock, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'gifts.add',
          entityType: 'gift',
          entityId: after.id,
          details: { after },
        },
        transaction,
      );
      return after;
    });
  }
}
