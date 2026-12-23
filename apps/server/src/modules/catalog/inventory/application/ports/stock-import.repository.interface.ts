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
  list(page: IPageRequest, supplierId?: number): Promise<IPage<IStockImport>>;
  hasAnyOfSupplier(supplierId: number, transaction: ITransaction): Promise<boolean>;
}

export const STOCK_IMPORT_REPOSITORY = Symbol('STOCK_IMPORT_REPOSITORY');
