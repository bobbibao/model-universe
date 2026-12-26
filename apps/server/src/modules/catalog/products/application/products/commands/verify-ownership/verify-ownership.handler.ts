import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { type IProductRecords, PRODUCT_RECORDS } from '../../ports/product-records.interface.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from '../../ports/product.repository.interface.js';
import { VerifyOwnershipCommand } from './verify-ownership.command.js';

@CommandHandler(VerifyOwnershipCommand)
export class VerifyOwnershipHandler implements ICommandHandler<VerifyOwnershipCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    @Inject(PRODUCT_RECORDS) private readonly records: IProductRecords,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  execute({ productId, reference, verifiedByUserId }: VerifyOwnershipCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const [product] = await this.products.lock([productId], transaction);
      if (product?.props.partnerId !== null) throw new NotFoundError('The product was not found.');
      if (await this.records.isHeldByPawn(productId, transaction))
        throw new ConflictError('The shop does not own this pawned unit yet.', { reason: 'OWNERSHIP_UNSETTLED' });
      product.verifyOwnership(reference);
      await this.products.save(product, transaction);
      await this.auditLog.record(
        {
          actorUserId: verifiedByUserId,
          action: 'products.verifyOwnership',
          entityType: 'product',
          entityId: productId,
          details: { reference },
        },
        transaction,
      );
    });
  }
}
