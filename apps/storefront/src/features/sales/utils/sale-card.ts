import type { IShopProductCardData } from '@/features/catalog/utils/product-card';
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
    salesChannel,
    rating,
    reviewCount,
    sold,
    condition,
    conditionLabels,
    ...prices
  }: SaleEvent['products'][number],
  { status, endsAt }: Pick<SaleEvent, 'status' | 'endsAt'>,
): IShopProductCardData => {
  const { listPriceVnd, salePriceVnd, discountPercent } = prices;
  const isRunning = status === 'running';
  return {
    id: String(id),
    name,
    href: `/san-pham/${slug}`,
    imageUrl,
    brandName,
    scale,
    isOutlet: salesChannel === 'outlet',
    isNew: condition === 'new',
    conditionBadge: '2hand',
    conditions: conditionLabels,
    listPriceVnd,
    salePriceVnd: isRunning ? salePriceVnd : listPriceVnd,
    discountPercent: isRunning ? discountPercent : 0,
    discountEndsAt: isRunning ? endsAt : null,
    rating,
    reviewCount,
    sold,
    stock,
    // Only goods of the shop itself are ever in a sale.
    isShopOwned: true,
  };
};
