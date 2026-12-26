import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ISaleItem } from '../../../domain/sale-items/sale-item.js';

/** Signed changes of one product. */
export interface IStockChange {
  readonly productId: number;
  readonly stock?: number;
  readonly sold?: number;
}

export interface IProductName {
  readonly id: number;
  readonly name: string;
}

export interface ISaleItemRepository {
  find(productIds: readonly number[], transaction?: ITransaction): Promise<ISaleItem[]>;
  /** Everything of the shop itself that customers can buy now. */
  listOwnOnSale(): Promise<ISaleItem[]>;
  /** Locks the products until the transaction ends, always in the order of their ids. */
  lock(productIds: readonly number[], transaction: ITransaction): Promise<ISaleItem[]>;
  /** By SKU, whatever their state; an unknown one is missing. */
  findNames(skus: readonly string[], transaction?: ITransaction): Promise<ReadonlyMap<string, IProductName>>;
  /** The product that took the place of this one when two entries of the same goods were merged. */
  findMergedInto(productId: number, transaction: ITransaction): Promise<number | null>;
  /** The stock after the change; `null`, and no change, when it would fall below zero. */
  changeStock(change: IStockChange, transaction: ITransaction): Promise<number | null>;
}

export const SALE_ITEM_REPOSITORY = Symbol('SALE_ITEM_REPOSITORY');
