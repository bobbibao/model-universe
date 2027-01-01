import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IStockImport } from '../../domain/stock-import.js';

export interface INewStockImport extends Omit<IStockImport, 'createdAt' | 'id'> {
  /** The same key of the same person is the same receipt, for ever. */
  readonly requestKey: string;
}

export interface IStockImportRepository {
  add(stockImport: INewStockImport, transaction: ITransaction): Promise<IStockImport>;
  find(id: number): Promise<IStockImport | null>;
  findByRequest(createdByUserId: number, requestKey: string, transaction: ITransaction): Promise<IStockImport | null>;
  /** The newest first. */
  list(page: IPageRequest, supplierId?: number, productId?: number): Promise<IPage<IStockImport>>;
  /** By product, when goods of it last came in; what never came in is missing. */
  lastReceivedAt(transaction: ITransaction): Promise<ReadonlyMap<number, Date>>;
  hasAnyOfSupplier(supplierId: number, transaction: ITransaction): Promise<boolean>;
}

export const STOCK_IMPORT_REPOSITORY = Symbol('STOCK_IMPORT_REPOSITORY');
