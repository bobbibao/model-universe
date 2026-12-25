import { FREESHIP_TIERS } from '@/lib/shop/shipping-offers';
import type { ProductCardView, ProductUnitView } from './data';

export interface IShopProductCardData {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  readonly imageUrl: string | null;
  readonly brandName: string | null;
  readonly scale: string | null;
  readonly isOutlet: boolean;
  readonly isNew: boolean;
  readonly conditionBadge: string;
  /** What is wrong with it: the first in short, all of them for the pointer. */
  readonly conditions: readonly string[];
  readonly listPriceVnd: number;
  readonly salePriceVnd: number;
  readonly discountPercent: number;
  readonly discountEndsAt: string | null;
  readonly rating: number;
  readonly reviewCount: number;
  readonly sold: number;
  readonly stock: number;
  /** Goods of a partner have no member price and no code of the shop. */
  readonly isShopOwned: boolean;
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
export const shortConditionLabel = (path: string): string => {
  const parts = path.split(' / ').map((part) => part.trim());
  const last = parts.at(-1) ?? path;
  const issue = PLACE.test(last) ? parts.slice(0, -1).findLast((part) => ISSUE.test(part)) : undefined;
  return issue === undefined ? last : `${issue} · ${last}`;
};

/** Without the percentage, which the badge says already. */
const faultsOf = (labels: readonly string[]): readonly string[] =>
  labels.filter((label) => !label.includes('%') && !label.toLowerCase().includes('độ mới'));

/** What the card of a product shows. */
export const toProductCardData = (product: ProductCardView): IShopProductCardData => ({
  id: String(product.id),
  name: product.name,
  href: `/san-pham/${product.slug}`,
  imageUrl: product.imageUrl,
  brandName: product.brandName,
  scale: product.scale,
  isOutlet: product.salesChannel === 'outlet',
  isNew: product.itemType === 'new',
  conditionBadge: toConditionBadge(product),
  conditions: faultsOf(product.conditionLabels),
  listPriceVnd: product.listPriceVnd,
  salePriceVnd: product.salePriceVnd,
  discountPercent: product.discountPercent,
  discountEndsAt: product.discountEndsAt,
  rating: product.rating,
  reviewCount: product.reviewCount,
  sold: product.sold,
  stock: product.stock,
  isShopOwned: product.partnerId === null,
});

/** The condition in the words of search engines: one with faults or missing parts is offered as damaged. */
export const seoConditionOf = ({ defects, missingAccessories, itemType }: ProductUnitView): string => {
  if (defects.length > 0) return 'defective';
  return missingAccessories.length > 0 ? 'incomplete' : itemType;
};
