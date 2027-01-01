import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../products/index.js';
import { ApproveSellingPriceCommand } from './approve-selling-price.command.js';

@CommandHandler(ApproveSellingPriceCommand)
export class ApproveSellingPriceHandler implements ICommandHandler<ApproveSellingPriceCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly products: ProductsFacade,
  ) {}

  execute({ productId, approvedByUserId }: ApproveSellingPriceCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const prices = await this.products.lockPrices(productId, transaction);
      const { sellingPriceVnd, buybackPriceVnd, sellingPriceApprovedAt } = prices;
      if (!sellingPriceVnd)
        throw new ConflictError('The product has no selling price yet.', { reason: 'NO_TARGET_PRICE' });
      if (sellingPriceApprovedAt) return;
      await this.products.approveSellingPrice(productId, approvedByUserId, transaction);
      await this.auditLog.record(
        {
          actorUserId: approvedByUserId,
          action: 'pricing.approveSellingPrice',
          entityType: 'product',
          entityId: productId,
          details: { sellingPriceVnd, buybackPriceVnd },
        },
        transaction,
      );
    });
  }
}
