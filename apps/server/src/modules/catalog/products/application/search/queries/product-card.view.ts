import type { ICategoryLabel } from '../../../../categories/index.js';
import type { ICatalogProduct } from '../ports/product.catalog.interface.js';
import type { IProductSalePrice } from '../../prices/ports/sale-prices.interface.js';

/** A product as customers see it in lists: no cost, S, supplier or date of receipt. */
export interface IProductCard
  extends
    IProductSalePrice,
    Pick<
      ICatalogProduct,
      | 'assemblyState'
      | 'brandName'
      | 'conditionNodeIds'
      | 'conditionPercent'
      | 'id'
      | 'imageUrl'
      | 'isFeatured'
      | 'isListPriceVerified'
      | 'itemType'
      | 'listPriceVnd'
      | 'modelCode'
      | 'modelFamilyId'
      | 'name'
      | 'partnerId'
      | 'rating'
      | 'reviewCount'
      | 'salesChannel'
      | 'scale'
      | 'slug'
      | 'sold'
      | 'stock'
      | 'updatedAt'
      | 'uuid'
    > {
  readonly category: ICategoryLabel | null;
  readonly conditionLabels: readonly string[];
}

/** One condition of a model on its page. */
export interface IProductUnitView
  extends
    IProductCard,
    Pick<
      ICatalogProduct,
      'boxCondition' | 'conditionNote' | 'defects' | 'includedAccessories' | 'missingAccessories' | 'sku'
    > {
  readonly images: readonly string[];
  /** The shop holds only its own goods with a proof of ownership. */
  readonly isHoldable: boolean;
}

export interface IProductPageView
  extends
    IProductUnitView,
    Pick<ICatalogProduct, 'description' | 'descriptionEn' | 'descriptionVi' | 'dimensions' | 'weight'> {
  /** The model in every condition, this one included, always in the same order. */
  readonly products: readonly IProductUnitView[];
}

/** A product as staff see it in lists. */
export interface IAdminProductCard
  extends
    IProductCard,
    Pick<
      ICatalogProduct,
      | 'createdAt'
      | 'importPriceVnd'
      | 'inventoryStatus'
      | 'isArchived'
      | 'listingStatus'
      | 'needsReview'
      | 'receivedAt'
      | 'sellingPriceVnd'
      | 'sku'
    > {}
