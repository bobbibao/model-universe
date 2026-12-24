import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from '../../ports/product.repository.interface.js';
import { ArchiveProductCommand } from './archive-product.command.js';

@CommandHandler(ArchiveProductCommand)
export class ArchiveProductHandler implements ICommandHandler<ArchiveProductCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  execute({ productId, archivedByUserId }: ArchiveProductCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const [product] = await this.products.lock([productId], transaction);
      if (!product) throw new NotFoundError('The product was not found.');
      const { isArchived, isFeatured, sku } = product.props;
      product.archive();
      if (isArchived && !isFeatured) return;
      await this.products.save(product, transaction);
      await this.auditLog.record(
        {
          actorUserId: archivedByUserId,
          action: 'products.archive',
          entityType: 'product',
          entityId: productId,
          details: { sku },
        },
        transaction,
      );
    });
  }
}
