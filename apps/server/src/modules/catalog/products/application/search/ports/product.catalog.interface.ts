import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ItemType } from '../../../domain/products/item-type.policy.js';
import type { IProductSheet } from '../../../domain/products/product-sheet.js';
import type { IRankedProduct } from '../../../domain/search/search-ranking.policy.js';

/** A product as lists show it. What customers may see of it is decided by `ProductCards`. */
export interface ICatalogProduct extends Pick<
  IProductSheet,
  | 'assemblyState'
  | 'boxCondition'
  | 'brandName'
  | 'categoryId'
  | 'conditionNote'
  | 'conditionPercent'
  | 'defects'
  | 'description'
  | 'descriptionEn'
  | 'descriptionVi'
  | 'dimensions'
  | 'imageUrl'
  | 'includedAccessories'
  | 'inventoryStatus'
  | 'isFeatured'
  | 'missingAccessories'
  | 'modelCode'
  | 'name'
  | 'scale'
  | 'sku'
  | 'weight'
> {
  readonly id: number;
  readonly uuid: string;
  readonly slug: string;
  readonly partnerId: number | null;
  readonly modelFamilyId: number | null;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly listPriceVnd: number;
  readonly isListPriceVerified: boolean;
  readonly sellingPriceVnd: number | null;
  readonly importPriceVnd: number;
  readonly stock: number;
  readonly sold: number;
  readonly rating: number;
  readonly reviewCount: number;
  readonly salesChannel: string;
  readonly isArchived: boolean;
  readonly listingStatus: string;
  readonly needsReview: boolean;
  readonly ownershipVerifiedAt: Date | null;
  readonly receivedAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** Each list means "one of these"; what is left out does not matter. */
export interface IProductFilter {
  /** What somebody typed: names, codes and known other names. */
  readonly text?: string | undefined;
  readonly categoryId?: number | undefined;
  readonly partnerId?: number | undefined;
  readonly brandNames?: readonly string[] | undefined;
  readonly scales?: readonly string[] | undefined;
  readonly itemTypes?: readonly ItemType[] | undefined;
  readonly conditionTypes?: readonly string[] | undefined;
  readonly conditionNodeIds?: readonly number[] | undefined;
  readonly assemblyStates?: readonly string[] | undefined;
  readonly salesChannel?: string | undefined;
  readonly minListPriceVnd?: number | undefined;
  readonly maxListPriceVnd?: number | undefined;
  readonly isInStock?: boolean | undefined;
  readonly isFeatured?: boolean | undefined;
}

export const SHOP_SORTS = ['newest', 'price_asc', 'price_desc', 'name', 'best_selling', 'rating'] as const;
export type ShopSort = (typeof SHOP_SORTS)[number];

export interface IFilterChoices {
  readonly brandNames: readonly string[];
  readonly scales: readonly string[];
  readonly minListPriceVnd: number;
  readonly maxListPriceVnd: number;
}

/** A model in one combination of conditions, at the approved S the shop computes services with. */
export interface IPricedCombination {
  readonly productId: number;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly sellingPriceVnd: number;
}

/** What customers can see: only sellable products, sold out or not. */
export interface IProductCatalog {
  list(filter: IProductFilter, sort: ShopSort, page: IPageRequest): Promise<IPage<ICatalogProduct>>;
  /** Every match with only what ranks it: a common word finds thousands. */
  listToRank(filter: IProductFilter): Promise<IRankedProduct[]>;
  /** In the order of the ids. */
  listByIds(ids: readonly number[]): Promise<ICatalogProduct[]>;
  choices(): Promise<IFilterChoices>;
  /** By id, public UUID or slug; a merged duplicate answers with the product it became. */
  find(key: number | string): Promise<ICatalogProduct | null>;
  /** It and the other conditions of its model from the same seller, by id. */
  listOfModel(product: ICatalogProduct): Promise<ICatalogProduct[]>;
  /** By product id, in display order. */
  galleriesOf(productIds: readonly number[]): Promise<ReadonlyMap<number, readonly string[]>>;
  /** In stock, those of the same category, brand and scale first. */
  listSimilar(product: ICatalogProduct): Promise<ICatalogProduct[]>;
  listCombinations(modelFamilyId: number): Promise<IPricedCombination[]>;
}

export const PRODUCT_CATALOG = Symbol('PRODUCT_CATALOG');
