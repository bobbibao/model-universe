import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ICatalogProduct, IProductFilter } from '../../search/ports/product.catalog.interface.js';

/** `held`: set aside for some reason. `review`: staff added it. `unplaced`: it has no checked place in the catalog. */
export const SHELF_STATES = ['active', 'archived', 'featured', 'held', 'review', 'unplaced'] as const;
export const SHELF_SORTS = ['id', 'name', 'listPriceVnd', 'stock', 'sold', 'createdAt', 'receivedAt'] as const;

export interface IShelfFilter extends Pick<IProductFilter, 'categoryId' | 'text'> {
  readonly states: readonly (typeof SHELF_STATES)[number][];
  /** Only products with exactly one of these numbers in stock. */
  readonly stockLevels: readonly number[];
}

export interface IShelfSort {
  readonly by: (typeof SHELF_SORTS)[number];
  readonly direction: 'asc' | 'desc';
}

export interface IShelfSummary {
  readonly models: number;
  readonly products: number;
  readonly stock: number;
  /** Every stock level there is under the other filters. */
  readonly stockLevels: readonly number[];
}

interface IStockCount {
  /** Products with something in stock. */
  readonly inStock: number;
  readonly stock: number;
}

export interface IBrandStats extends IStockCount {
  readonly brandName: string;
  readonly models: number;
  readonly costVnd: number;
  readonly sellingValueVnd: number;
}

/** The shop's own products that are not archived. */
export interface IShelfStats {
  readonly totals: Omit<IBrandStats, 'brandName'> & {
    readonly products: number;
    readonly names: number;
    readonly brands: number;
    readonly outOfStock: number;
    readonly listValueVnd: number;
    /** In stock, but nobody knows what they cost. */
    readonly withoutCost: number;
    readonly averageDaysInStock: number;
  };
  readonly brands: readonly IBrandStats[];
  readonly conditions: readonly (IStockCount & { readonly condition: string; readonly products: number })[];
}

/** What staff see: every product, hidden ones too, without merged duplicates. */
export interface IProductShelf {
  list(filter: IShelfFilter, sort: IShelfSort, page: IPageRequest): Promise<IPage<ICatalogProduct>>;
  /** The products of one model from one seller together, the newest first. */
  listByModel(filter: IShelfFilter, page: IPageRequest): Promise<IPage<readonly ICatalogProduct[]>>;
  summarize(filter: IShelfFilter): Promise<IShelfSummary>;
  stats(): Promise<IShelfStats>;
}

export const PRODUCT_SHELF = Symbol('PRODUCT_SHELF');
