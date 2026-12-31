import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { INewProductChange, IProductChange } from '../../domain/product-change.js';

/** Append-only. */
export interface IProductChangeRepository {
  /** Whoever comes with the same key of the same connection waits until the transaction ends. */
  lockKey(connectionId: number, requestKey: string, transaction: ITransaction): Promise<void>;
  findByKey(connectionId: number, requestKey: string, transaction?: ITransaction): Promise<IProductChange | null>;
  /** Those of the addresses that a product showed before or after any change. */
  findRecordedPictures(urls: readonly string[]): Promise<ReadonlySet<string>>;
  add(change: INewProductChange, transaction: ITransaction): Promise<IProductChange>;
  /** Locked until the transaction ends. */
  lock(
    id: number,
    transaction: ITransaction,
  ): Promise<{ readonly change: IProductChange; readonly isUndone: boolean } | null>;
}

export const PRODUCT_CHANGE_REPOSITORY = Symbol('PRODUCT_CHANGE_REPOSITORY');
