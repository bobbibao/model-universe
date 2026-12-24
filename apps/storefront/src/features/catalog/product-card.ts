import type { IProductCardData } from '@mu/ui';
import type { ProductCardView, ProductUnitView } from './data';

/** The price without the discount, and beside it what a customer pays while one runs. */
export const toPrices = ({ listPriceVnd, salePriceVnd, discountPercent }: ProductCardView) =>
  salePriceVnd < listPriceVnd ? { priceVnd: listPriceVnd, salePriceVnd, discountPercent } : { priceVnd: salePriceVnd };

const toConditionBadge = ({ itemType, conditionPercent }: ProductCardView): string => {
  if (itemType === 'new') return 'New';
  return conditionPercent ? `2hand / ${String(conditionPercent)}%` : '2hand';
};

/** What a card of the component library shows of a product. */
export const toProductCardData = (product: ProductCardView): IProductCardData => ({
  id: String(product.id),
  name: product.name,
  href: `/san-pham/${product.slug}`,
  imageUrl: product.imageUrl,
  brandName: product.brandName,
  ...toPrices(product),
  discountEndsAt: product.discountEndsAt,
  rating: product.rating,
  reviewCount: product.reviewCount,
  soldCount: product.sold,
  stock: product.stock,
  isSoldOut: product.stock <= 0,
  conditionBadge: toConditionBadge(product),
  conditionTone: product.itemType === 'new' ? 'brand' : 'gold',
  tags: product.scale ? [product.scale] : [],
});

/** The condition in the words of search engines: one with faults or missing parts is offered as damaged. */
export const seoConditionOf = ({ defects, missingAccessories, itemType }: ProductUnitView): string => {
  if (defects.length > 0) return 'defective';
  return missingAccessories.length > 0 ? 'incomplete' : itemType;
};
