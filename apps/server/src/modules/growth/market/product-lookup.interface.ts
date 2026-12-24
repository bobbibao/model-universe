import type { Transaction } from 'sequelize';

/** Files and collectors name our products by SKU; `ProductsFacade` finds them by id only. */
export interface IProductLookup {
  /** Our products with these SKUs; an unknown one is missing. */
  findIdsBySku(skus: readonly string[], transaction?: Transaction): Promise<ReadonlyMap<string, number>>;
}

export const PRODUCT_LOOKUP = Symbol('PRODUCT_LOOKUP');
