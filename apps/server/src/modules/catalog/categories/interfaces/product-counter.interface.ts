export interface IProductCounter {
  /** By category id; a category without products is missing. */
  countByCategory(options: { readonly isOnlyVisible: boolean }): Promise<ReadonlyMap<number, number>>;
}
