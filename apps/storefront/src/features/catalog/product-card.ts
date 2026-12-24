import type { IProductCardData } from '@mu/ui';
import { FREESHIP_TIERS } from '@/lib/shipping-offers';
import type { ProductCardView, ProductUnitView } from './data';

export interface IShopProductCardData extends IProductCardData {
  /** Goods of a partner are bought from the partner, not with the bag. */
  readonly isShopOwned?: boolean | undefined;
}

/** Whether one of them alone is enough for a code with free shipping. */
export const isFreeShipping = (priceVnd: number): boolean =>
  FREESHIP_TIERS.some(({ minOrderVnd }) => priceVnd >= minOrderVnd);

/** The price without the discount, and beside it what a customer pays while one runs. */
export const toPrices = ({ listPriceVnd, salePriceVnd, discountPercent }: ProductCardView) =>
  salePriceVnd < listPriceVnd ? { priceVnd: listPriceVnd, salePriceVnd, discountPercent } : { priceVnd: salePriceVnd };

const toConditionBadge = ({ itemType, conditionPercent }: ProductCardView): string => {
  if (itemType === 'new') return 'New';
  return conditionPercent ? `2hand / ${String(conditionPercent)}%` : '2hand';
};

const PLACE = /^(tay|chân|vai|khuỷu|đầu|thân|phần|left|right|head|torso|arm|leg|waist|elbow|shoulder)(\s|$)/i;
const ISSUE = /^(lỏng|gãy|thiếu|trầy|nứt|vết|loose|broken|missing|scratches|cracked|nub)(\s|$)/i;

/** The last part of a path of conditions; a place on the model also says what is wrong there. */
const shortConditionLabel = (path: string): string => {
  const parts = path.split(' / ').map((part) => part.trim());
  const last = parts.at(-1) ?? path;
  const issue = PLACE.test(last) ? parts.slice(0, -1).findLast((part) => ISSUE.test(part)) : undefined;
  return issue === undefined ? last : `${issue} · ${last}`;
};

/** The first condition beside the percentage, which the badge says already, and how many more there are. */
export const conditionTags = (labels: readonly string[]): readonly string[] => {
  const [first, ...others] = labels.filter((label) => !label.includes('%') && !label.toLowerCase().includes('độ mới'));
  if (first === undefined) return [];
  return [shortConditionLabel(first), ...(others.length > 0 ? [`+${String(others.length)}`] : [])];
};

/** What a card of the component library shows of a product. */
export const toProductCardData = (product: ProductCardView): IShopProductCardData => ({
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
  isShopOwned: product.partnerId === null,
  isFreeShipping: product.partnerId === null && isFreeShipping(product.salePriceVnd),
  tags: [
    ...(product.scale ? [product.scale] : []),
    ...(product.salesChannel === 'outlet' ? ['Outlet'] : []),
    ...conditionTags(product.conditionLabels),
  ],
});

/** The condition in the words of search engines: one with faults or missing parts is offered as damaged. */
export const seoConditionOf = ({ defects, missingAccessories, itemType }: ProductUnitView): string => {
  if (defects.length > 0) return 'defective';
  return missingAccessories.length > 0 ? 'incomplete' : itemType;
};
