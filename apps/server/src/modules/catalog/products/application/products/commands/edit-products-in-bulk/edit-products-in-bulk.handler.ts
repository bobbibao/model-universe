import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../media/index.js';
import type { Product } from '../../../../domain/products/product.entity.js';
import { type IProductRecords, PRODUCT_RECORDS } from '../../ports/product-records.interface.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from '../../ports/product.repository.interface.js';
import { changedFields } from '../../services/product-audit.js';
import { ProductPlacer } from '../../services/product.placer.js';
import { EditProductsInBulkCommand, type IBulkResult } from './edit-products-in-bulk.command.js';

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
      for (const product of products) {
        const before = product.props;
        const { itemType, conditionNodeIds, isFeatured } = changes;
        const isMoved = itemType !== undefined || conditionNodeIds !== undefined;
        const place = isMoved
          ? await this.placer.place({ itemType, conditionNodeIds }, product.identity, product, transaction)
          : null;
        product.editInBulk({ place, isFeatured }, seen.get(before.id) ?? new Date(0), {
          isPictureUploaded: this.media.isUploadedPicture(before.imageUrl),
          hasHistory: isMoved && (await this.records.hasHistory(before.id, transaction)),
        });
        const fields = changedFields(before, product.props);
        if (fields.length === 0) continue;
        // At once: the next product must not take the same place.
        await this.products.save(product, transaction);
        await this.placer.remember(product, transaction);
        edited.push({ product, fields });
      }
      await this.record(edited, editedByUserId, transaction);
      return { selectedCount: products.length, updatedCount: edited.length };
    });
  }

  private async record(
    edited: readonly { readonly product: Product; readonly fields: readonly string[] }[],
    actorUserId: number,
    transaction: ITransaction,
  ): Promise<void> {
    for (const { product, fields } of edited) {
      const { id: entityId, combinationKey, isFeatured } = product.props;
      const details = { fields, combinationKey, isFeatured };
      await this.auditLog.record(
        { actorUserId, action: 'products.editInBulk', entityType: 'product', entityId, details },
        transaction,
      );
    }
  }
}
