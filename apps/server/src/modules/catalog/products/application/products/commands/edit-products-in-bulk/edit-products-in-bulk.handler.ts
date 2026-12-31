import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { DomainError, type IErrorDetail } from '#common/domain/domain.error.js';
import { ConflictError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../media/index.js';
import type { Product } from '../../../../domain/products/product.entity.js';
import { type IProductRecords, PRODUCT_RECORDS } from '../../product-records.interface.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from '../../product.repository.interface.js';
import { changedFields } from '../../product-audit.js';
import { ProductPlacer } from '../../product.placer.js';
import { EditProductsInBulkCommand, type IBulkChanges, type IBulkResult } from './edit-products-in-bulk.command.js';

@CommandHandler(EditProductsInBulkCommand)
export class EditProductsInBulkHandler implements ICommandHandler<EditProductsInBulkCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    @Inject(PRODUCT_RECORDS) private readonly records: IProductRecords,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly placer: ProductPlacer,
    private readonly media: MediaFacade,
  ) {}

  execute({ items, changes, editedByUserId }: EditProductsInBulkCommand): Promise<IBulkResult> {
    const seen = new Map(items.map(({ productId, expectedUpdatedAt }) => [productId, expectedUpdatedAt]));
    return this.unitOfWork.run(async (transaction) => {
      await this.placer.lock(transaction);
      const products = await this.products.lock([...seen.keys()], transaction);
      if (products.length !== seen.size)
        throw new ConflictError('A product is gone. Reload and choose them again.', { reason: 'BULK_PRODUCT_CHANGED' });
      const edited: { product: Product; fields: string[] }[] = [];
      const refusals: IErrorDetail[] = [];
      for (const product of products) {
        const before = product.props;
        try {
          await this.edit(product, changes, seen.get(before.id) ?? new Date(0), transaction);
        } catch (error) {
          if (!(error instanceof DomainError)) throw error;
          const path = `items.${items.findIndex(({ productId }) => productId === before.id)}`;
          refusals.push({ path, message: error.message, ...(error.reason && { reason: error.reason }) });
          continue;
        }
        const fields = changedFields(before, product.props);
        if (fields.length === 0) continue;
        // At once: the next product must not take the same place.
        await this.products.save(product, transaction);
        await this.placer.remember(product, transaction);
        edited.push({ product, fields });
      }
      if (refusals.length > 0)
        throw new ConflictError('Nothing was changed: some products do not qualify.', {
          reason: 'BULK_PRODUCT_BLOCKED',
          details: refusals,
        });
      await this.record(edited, editedByUserId, transaction);
      return { selectedCount: products.length, updatedCount: edited.length };
    });
  }

  private async edit(
    product: Product,
    { itemType, conditionNodeIds, ...changes }: IBulkChanges,
    expectedUpdatedAt: Date,
    transaction: ITransaction,
  ): Promise<void> {
    const { id, imageUrl } = product.props;
    const isMoved = itemType !== undefined || conditionNodeIds !== undefined;
    const place = isMoved
      ? await this.placer.place({ itemType, conditionNodeIds }, product.identity, product, transaction)
      : undefined;
    product.editInBulk({ ...changes, place }, expectedUpdatedAt, {
      isPictureUploaded: this.media.isUploadedPicture(imageUrl),
      hasHistory: isMoved && (await this.records.hasHistory(id, transaction)),
    });
    const isForSale = changes.isArchived === false || changes.inventoryStatus === 'available';
    if (isForSale && !product.props.isArchived && (await this.records.isHeldByPawn(id, transaction)))
      throw new ConflictError('The shop does not own this pawned unit yet.', { reason: 'OWNERSHIP_UNSETTLED' });
  }

  private async record(
    edited: readonly { readonly product: Product; readonly fields: readonly string[] }[],
    actorUserId: number,
    transaction: ITransaction,
  ): Promise<void> {
    for (const { product, fields } of edited) {
      const {
        id: entityId,
        combinationKey,
        isFeatured,
        isArchived,
        inventoryStatus,
        isServiceReference,
      } = product.props;
      const details = { fields, combinationKey, isFeatured, isArchived, inventoryStatus, isServiceReference };
      await this.auditLog.record(
        { actorUserId, action: 'products.editInBulk', entityType: 'product', entityId, details },
        transaction,
      );
    }
  }
}
