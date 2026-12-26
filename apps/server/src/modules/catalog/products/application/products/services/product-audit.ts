import type { Product } from '../../../domain/products/product.entity.js';

/** The prices as the audit log keeps them. */
export const pricesOf = ({ props }: Product) => ({
  sellingPriceVnd: props.sellingPriceVnd,
  listPriceVnd: props.listPriceVnd,
  buybackPriceVnd: props.buybackPriceVnd,
  importPriceVnd: props.importPriceVnd,
});

/** Which fields differ, without the values of long texts. */
export const changedFields = (before: object, after: object): string[] => {
  const earlier = new Map(Object.entries(before));
  return Object.entries(after)
    .filter(([field, value]) => field !== 'updatedAt' && JSON.stringify(value) !== JSON.stringify(earlier.get(field)))
    .map(([field]) => field);
};
