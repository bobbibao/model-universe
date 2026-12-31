import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Product } from '../../domain/products/product.entity.js';
import type { IModelIdentity, IProductSheet } from '../../domain/products/product-sheet.js';

export interface IProductRepository {
  nextId(transaction: ITransaction): Promise<number>;
  add(product: Product, transaction: ITransaction): Promise<void>;
  find(id: number): Promise<Product | null>;
  /** In the order of their ids, locked until the transaction ends; an unknown one is missing. */
  lock(ids: readonly number[], transaction: ITransaction): Promise<Product[]>;
  /** Never writes the stock and the cost: they belong to `inventory`. */
  save(product: Product, transaction: ITransaction): Promise<void>;
  findIdBySku(sku: string, transaction: ITransaction): Promise<number | null>;
  findIdByCombination(combinationKey: string, transaction: ITransaction): Promise<number | null>;
  /** Every product of a model carries the same identity. */
  saveIdentity(
    modelFamilyId: number,
    identity: IModelIdentity & Partial<Pick<IProductSheet, 'assemblyState'>>,
    transaction: ITransaction,
  ): Promise<void>;
}

export const PRODUCT_REPOSITORY = Symbol('PRODUCT_REPOSITORY');
