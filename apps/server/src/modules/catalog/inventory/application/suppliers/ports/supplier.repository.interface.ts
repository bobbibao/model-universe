import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ISupplier, ISupplierDetails } from '../../../domain/suppliers/supplier.js';

export const SUPPLIER_SORT_KEYS = ['id', 'name', 'contactName', 'createdAt'] as const;

export interface ISupplierSearch extends IPageRequest {
  /** A part of the name or of a contact. */
  readonly text?: string | undefined;
  readonly isActive?: boolean | undefined;
  readonly sort: (typeof SUPPLIER_SORT_KEYS)[number];
  readonly direction: 'asc' | 'desc';
}

export interface ISupplierRepository {
  search(search: ISupplierSearch): Promise<IPage<ISupplier>>;
  /** By name. */
  listActive(): Promise<ISupplier[]>;
  /** By id; an unknown one is missing. */
  findMany(ids: readonly number[]): Promise<ReadonlyMap<number, ISupplier>>;
  /** Nobody changes or removes it until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<ISupplier | null>;
  add(details: ISupplierDetails): Promise<ISupplier>;
  /** `null` when there is none. */
  update(id: number, details: ISupplierDetails): Promise<ISupplier | null>;
  remove(id: number, transaction: ITransaction): Promise<void>;
}

export const SUPPLIER_REPOSITORY = Symbol('SUPPLIER_REPOSITORY');
