import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { FindOptions } from 'sequelize';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { MediaFacade } from '../../../../media/index.js';
import type {
  IReadOptions,
  ITradeProductReader,
} from '../../../application/sale-items/trade-product.reader.interface.js';
import type { ITradeProduct } from '../../../domain/sale-items/trade-product.js';
import { ProductImageModel } from '../products/product-image.model.js';
import { ProductModel } from '../products/product.model.js';

const inTransaction = ({ transaction, lock = false }: IReadOptions): Pick<FindOptions, 'transaction' | 'lock'> =>
  transaction ? { transaction: toSequelizeTransaction(transaction), lock } : {};

/** The names and the order are part of the digest: reviews of the first shop stay valid. */
const reviewed = (row: ProductModel) => ({
  sku: row.sku,
  price: row.priceVnd,
  pricingReferenceMemberVnd: row.pricingReferenceMemberVnd,
  condition: row.condition,
  modelFamilyId: row.modelFamilyId,
  itemTypeKey: row.itemTypeKey,
  conditionNodeIds: row.conditionNodeIds,
  conditionNote: row.conditionNote,
  missingAccessories: row.missingAccessories,
  defects: row.defects,
  includedAccessories: row.includedAccessories,
  boxCondition: row.boxCondition,
  assemblyState: row.assemblyState,
  imageUrl: row.imageUrl,
});

@Injectable()
export class TradeProductReader implements ITradeProductReader {
  constructor(private readonly media: MediaFacade) {}

  find(id: number, options: IReadOptions = {}): Promise<ITradeProduct | null> {
    return this.findOne({ id }, options);
  }

  findByCombination(combinationKey: string, options: IReadOptions = {}): Promise<ITradeProduct | null> {
    return this.findOne({ combinationKey }, options);
  }

  findFirstOfModel(modelFamilyId: number, options: IReadOptions = {}): Promise<ITradeProduct | null> {
    return this.findOne({ modelFamilyId, partnerId: null }, options);
  }

  async listingDigest(id: number, options: IReadOptions = {}): Promise<string> {
    const row = await ProductModel.findByPk(id, inTransaction(options));
    const images = await ProductImageModel.findAll({ where: { productId: id }, ...inTransaction(options) });
    // Sorted by code unit, as the digests of today's reviews are.
    const photos = images.map(({ url }) => url).toSorted((one, other) => (one < other ? -1 : Number(one > other)));
    return createHash('sha256')
      .update(JSON.stringify({ ...(row && reviewed(row)), photos }))
      .digest('hex');
  }

  /** Loose parts are neither bought back nor taken in a trade by the rules of models. */
  private async findOne(where: object, options: IReadOptions): Promise<ITradeProduct | null> {
    const row = await ProductModel.findOne({
      where: { ...where, kind: 'model' },
      order: [['id', 'ASC']],
      ...inTransaction(options),
    });
    return row && this.toTradeProduct(row);
  }

  private toTradeProduct(row: ProductModel): ITradeProduct {
    const isAvailable = row.inventoryStatus === 'available';
    return {
      id: row.id as number,
      partnerId: row.partnerId,
      name: row.name,
      sku: row.sku,
      slug: row.slug,
      imageUrl: row.imageUrl,
      hasUploadedPhoto: this.media.isUploadedPicture(row.imageUrl),
      brandName: row.brandName,
      modelCode: row.modelCode,
      condition: row.condition,
      modelFamilyId: row.modelFamilyId,
      itemTypeKey: row.itemTypeKey,
      combinationKey: row.combinationKey,
      listPriceVnd: row.priceVnd,
      sellingPriceVnd: row.pricingReferenceMemberVnd,
      preownedPriceVnd: row.pricingReferencePreownedVnd,
      priceApprovedAt: row.targetPriceApprovedAt,
      isServiceReference: row.serviceReferenceEnabled,
      needsReview: row.catalogReviewRequired,
      isAvailable,
      isArchived: row.isArchived,
      isListed: !row.isArchived && isAvailable && row.listingStatus === 'published' && row.catalogCanonicalId === null,
      stock: row.stock,
    };
  }
}
