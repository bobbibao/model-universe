import { conditionTags, type IShopProductCardData, isFreeShipping } from '@/features/catalog/product-card';
import type { SaleEvent } from './data';

/** Before the start a customer still pays today's price, so the card shows only the planned percentage. */
export const toSaleCard = (
  {
    id,
    name,
    slug,
    imageUrl,
    brandName,
    scale,
    stock,
    condition,
    conditionLabels,
    ...prices
  }: SaleEvent['products'][number],
  { status, endsAt }: Pick<SaleEvent, 'status' | 'endsAt'>,
): IShopProductCardData => {
  const { listPriceVnd, salePriceVnd, discountPercent } = prices;
  const planned = status === 'upcoming' ? [`-${String(discountPercent)}%`] : [];
  return {
    id: String(id),
    name,
    href: `/san-pham/${slug}`,
    imageUrl,
    brandName,
    ...(salePriceVnd < listPriceVnd
      ? {
          priceVnd: listPriceVnd,
          salePriceVnd,
          ...(status === 'running' && { discountPercent, discountEndsAt: endsAt }),
        }
      : { priceVnd: salePriceVnd }),
    stock,
    isSoldOut: stock <= 0,
    conditionBadge: condition === 'new' ? 'New' : '2hand',
    conditionTone: condition === 'new' ? 'brand' : 'gold',
    // Only goods of the shop itself are ever in a sale.
    isShopOwned: true,
    isFreeShipping: isFreeShipping(salePriceVnd),
    tags: [...planned, ...(scale ? [scale] : []), ...conditionTags(conditionLabels)],
  };
};
