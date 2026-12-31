import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { ConditionsFacade } from '../../../conditions/index.js';
import { MediaFacade } from '../../../media/index.js';
import type { IEditor, IProductChanges, IProductProps, Product } from '../../domain/products/product.entity.js';
import { changedFields, pricesOf } from './product-audit.js';
import { type IProductRecords, PRODUCT_RECORDS } from './product-records.interface.js';
import { type IPlaceChoice, ProductPlacer } from './product.placer.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from './product.repository.interface.js';

export interface IProductEdit {
  readonly before: IProductProps;
  readonly after: IProductProps;
}

@Injectable()
export class ProductEditor {
  constructor(
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    @Inject(PRODUCT_RECORDS) private readonly records: IProductRecords,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly conditions: ConditionsFacade,
    private readonly placer: ProductPlacer,
    private readonly media: MediaFacade,
  ) {}

  async edit(
    productId: number,
    changes: IProductChanges & { readonly place: IPlaceChoice },
    editor: IEditor,
    transaction: ITransaction,
  ): Promise<IProductEdit> {
    await this.placer.lock(transaction);
    const [product] = await this.products.lock([productId], transaction);
    if (!product) throw new NotFoundError('The product was not found.');
    product.assertOfShop();
    const before = product.props;
    const prices = pricesOf(product);
    const { place: choice, ...content } = changes;

    const place = await this.placer.place(choice, { ...before, ...content.sheet }, product, transaction);
    product.edit(content, place, editor, {
      isPictureUploaded: this.media.isUploadedPicture(content.sheet.imageUrl ?? before.imageUrl),
      hasHistory: await this.records.hasHistory(productId, transaction),
    });
    await this.placer.assertSkuFree(product.props.sku, transaction, productId);
    if (!product.props.isArchived && (await this.records.isHeldByPawn(productId, transaction)))
      throw new ConflictError('The shop does not own this pawned unit yet.', { reason: 'OWNERSHIP_UNSETTLED' });

    await this.products.save(product, transaction);
    await this.placer.remember(product, transaction);
    await this.shareIdentity(product, before, place.modelFamilyId, transaction);
    const details = { fields: changedFields(before, product.props), pricesBefore: prices, prices: pricesOf(product) };
    await this.auditLog.record(
      { actorUserId: editor.userId, action: 'products.edit', entityType: 'product', entityId: productId, details },
      transaction,
    );
    return { before, after: product.props };
  }

  /** Every condition of a model shows the same name, texts and box. */
  private async shareIdentity(
    { identity, props: { assemblyState } }: Product,
    { modelKind }: IProductProps,
    modelFamilyId: number,
    transaction: ITransaction,
  ): Promise<void> {
    const { name, brandName, modelCode, scale } = identity;
    await this.conditions.renameFamily(modelFamilyId, { name, brandName, modelCode, scale, identity }, transaction);
    // A Metal Build comes assembled, a kit does not: units of the model follow when that was corrected.
    const isCorrected = identity.modelKind !== modelKind && [identity.modelKind, modelKind].includes('metal_build');
    const shared = { ...identity, ...(isCorrected && { assemblyState }) };
    await this.products.saveIdentity(modelFamilyId, shared, transaction);
  }
}
