import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { MediaFacade } from '../../../media/index.js';
import { type IEditor, type INewProduct, Product } from '../../domain/products/product.entity.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from './product.repository.interface.js';
import { pricesOf } from './product-audit.js';
import { type IPlaceChoice, ProductPlacer } from './product.placer.js';

export interface IProductRequest extends Pick<
  INewProduct,
  'importPriceVnd' | 'isArchived' | 'sellingPriceVnd' | 'sheet'
> {
  readonly place: IPlaceChoice;
}

@Injectable()
export class ProductAdder {
  constructor(
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly placer: ProductPlacer,
    private readonly media: MediaFacade,
  ) {}

  /** Finds its place in the catalog first. */
  async addAt(
    { place: choice, ...product }: IProductRequest,
    editor: IEditor,
    transaction: ITransaction,
  ): Promise<number> {
    await this.placer.lock(transaction);
    const place = await this.placer.place(choice, product.sheet, null, transaction);
    return this.add({ ...product, place }, editor, transaction);
  }

  /** After `ProductPlacer.lock` and `place`. */
  async add(request: Omit<INewProduct, 'id'>, editor: IEditor, transaction: ITransaction): Promise<number> {
    const { sku, imageUrl } = request.sheet;
    await this.placer.assertSkuFree(sku, transaction);
    const id = await this.products.nextId(transaction);
    const isPictureUploaded = this.media.isUploadedPicture(imageUrl);
    const product = Product.add({ ...request, id }, editor, { isPictureUploaded });
    await this.products.add(product, transaction);
    await this.placer.remember(product, transaction);
    await this.auditLog.record(
      {
        actorUserId: editor.userId,
        action: 'products.add',
        entityType: 'product',
        entityId: id,
        details: { sku, combinationKey: product.props.combinationKey, prices: pricesOf(product) },
      },
      transaction,
    );
    return id;
  }
}
