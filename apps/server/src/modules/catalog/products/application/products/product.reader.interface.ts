import type { Product } from '../../domain/products/product.entity.js';
import type { IProductSourceView } from './queries/product.view.js';

/** What is shown next to a product but is no part of its rules. */
export interface IProductExtras {
  readonly slug: string;
  readonly sold: number;
  readonly source: IProductSourceView | null;
}

export interface IProductReader {
  findExtras(productId: number): Promise<IProductExtras>;
  /** The products of the same model and seller, new ones first; without a model only itself. */
  listOfModel(product: Product): Promise<Product[]>;
  /** Those of the addresses that any product shows, hidden ones too. */
  findShownPictures(urls: readonly string[]): Promise<ReadonlySet<string>>;
}

export const PRODUCT_READER = Symbol('PRODUCT_READER');
