import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPriceCounts, IProductPrices } from '../../domain/sale-items/product-prices.js';

export interface IPriceSearch extends IPageRequest {
  /** A part of the name or the SKU. */
  readonly text?: string | undefined;
  /** Only what `IPriceCounts` counts under this name. */
  readonly only?: Exclude<keyof IPriceCounts, 'products'> | undefined;
  /** Only these products. */
  readonly ids?: readonly number[] | undefined;
}

/** Only the shop's own products: a partner prices its listing itself. */
export interface IProductPricesRepository {
  /** By id, archived products left out. */
  search(search: IPriceSearch): Promise<IPage<IProductPrices>>;
  count(): Promise<IPriceCounts>;
  /** Locked until the transaction ends. */
  lock(productId: number, transaction: ITransaction): Promise<(IProductPrices & { partnerId: number | null }) | null>;
  saveApproval(
    approval: { readonly productId: number; readonly approvedByUserId: number; readonly approvedAt: Date },
    transaction: ITransaction,
  ): Promise<void>;
}

export const PRODUCT_PRICES_REPOSITORY = Symbol('PRODUCT_PRICES_REPOSITORY');
