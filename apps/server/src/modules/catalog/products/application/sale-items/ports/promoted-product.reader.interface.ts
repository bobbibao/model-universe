import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ItemType } from '../../../domain/products/item-type.policy.js';

/** A product with all its photos, in the order of the shop. */
export interface IPhotographedProduct {
  readonly id: number;
  readonly sku: string;
  readonly name: string;
  /** As it is stored: an older product without a model family says `new`. */
  readonly itemType: ItemType;
  readonly listPriceVnd: number;
  readonly imageUrl: string;
  readonly images: readonly { readonly id: number; readonly url: string }[];
  /** The seller; `null` for the shop's own goods. */
  readonly partnerId: number | null;
  /** Published and not archived; staff may still have set it aside. */
  readonly isListed: boolean;
}

/** Any product with what a promotion is held against. */
export interface ICataloguedProduct {
  readonly id: number;
  readonly sku: string;
  readonly partnerId: number | null;
  readonly categoryId: number | null;
  readonly listPriceVnd: number;
  /** The price of the latest receipt. */
  readonly importPriceVnd: number;
  readonly isArchived: boolean;
  readonly createdAt: Date;
}

/** Everything that is given has to fit. */
export interface IPhotographedFilter {
  readonly ids?: readonly number[] | undefined;
  readonly skus?: readonly string[] | undefined;
  /** Only what customers can see and buy, stock aside. */
  readonly isSellable?: true;
}

/** Products as campaigns look at them. */
export interface IPromotedProductReader {
  /** By name. */
  listPhotographed(filter: IPhotographedFilter, transaction?: ITransaction): Promise<IPhotographedProduct[]>;
  /** The whole catalog, archived products included, by id. */
  listCatalogued(transaction: ITransaction): Promise<ICataloguedProduct[]>;
}

export const PROMOTED_PRODUCT_READER = Symbol('PROMOTED_PRODUCT_READER');
