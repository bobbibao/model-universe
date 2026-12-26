import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IReceivableProduct } from '../../../domain/sale-items/receiving.policy.js';

export interface IUnitReceipt {
  readonly productId: number;
  /** What the shop paid or lent for it. */
  readonly unitCostVnd: number;
  /** The proof that the shop owns it; `null` when none is kept with the product. */
  readonly ownershipReference: string | null;
}

export interface IReceivableProductRepository {
  /** In the order of their ids, locked until the transaction ends. */
  lock(productIds: readonly number[], transaction: ITransaction): Promise<IReceivableProduct[]>;
  saveImportPrice(productId: number, importPriceVnd: number, transaction: ITransaction): Promise<void>;
  saveUnitReceipt(receipt: IUnitReceipt, transaction: ITransaction): Promise<void>;
  hasAnyOfSupplier(supplierId: number, transaction: ITransaction): Promise<boolean>;
}

export const RECEIVABLE_PRODUCT_REPOSITORY = Symbol('RECEIVABLE_PRODUCT_REPOSITORY');
