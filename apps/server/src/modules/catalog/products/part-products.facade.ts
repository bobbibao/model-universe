import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPackaging } from './domain/sale-items/sale-item.js';

/** What carts, orders, parcels and the stock need to know of a loose part. */
export interface IPartProduct {
  readonly id: number;
  readonly sku: string;
  readonly name: string;
  readonly description: string | null;
  /** The cover; empty for a draft without a photo. */
  readonly imageUrl: string;
  readonly images: readonly string[];
  readonly listPriceVnd: number;
  readonly dimensions: string | null;
  readonly packaging: IPackaging | null;
  /** Otherwise it is second-hand. */
  readonly isNew: boolean;
  /** Orders keep both of them, so that a later change never rewrites what the customer bought. */
  readonly conditionNote: string;
  readonly defects: readonly string[];
  /** Customers can buy it. */
  readonly isListed: boolean;
}

export interface IStoredPartProduct extends IPartProduct {
  readonly slug: string;
  readonly stock: number;
  readonly sold: number;
  /** The price of the latest receipt; 0 when nobody entered one. */
  readonly importPriceVnd: number;
  readonly createdAt: Date;
}

/** One product of the shop that is a model, whether it is on sale, sold out or no longer sold. */
export interface IOwnModel {
  readonly id: number;
  readonly sku: string;
  readonly name: string;
  /** What else people call it. */
  readonly otherNames: readonly string[];
  readonly brandName: string;
  readonly modelCode: string | null;
  readonly scale: string | null;
  readonly imageUrl: string;
  /** The new one and the second-hand ones of a model share it. */
  readonly modelFamilyId: number | null;
  readonly isNew: boolean;
}

/** Keeps the product of each loose part, for `catalog/parts`, and names the models that parts can fit. */
export abstract class PartProductsFacade {
  abstract nextId(transaction: ITransaction): Promise<number>;
  abstract add(product: IPartProduct, transaction: ITransaction): Promise<void>;
  /** Never writes the stock and the cost: they belong to `inventory`. */
  abstract save(product: IPartProduct, transaction: ITransaction): Promise<void>;
  /** By id; an unknown one is missing. */
  abstract find(ids: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, IStoredPartProduct>>;
  abstract lock(id: number, transaction: ITransaction): Promise<IStoredPartProduct | null>;
  abstract findIdBySlug(slug: string): Promise<number | null>;
  /** Of any product: a SKU names one thing in the whole shop. */
  abstract isSkuTaken(sku: string, transaction: ITransaction): Promise<boolean>;
  /** Orders, receipts or anything else point to it. */
  abstract hasHistory(id: number, transaction?: ITransaction): Promise<boolean>;
  /** The models of the shop itself, not of partners, by name. */
  abstract listOwnModels(): Promise<IOwnModel[]>;
}
