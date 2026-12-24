import type { IProductCardData } from '@mu/ui';
import type { SaleEvent } from './data';

/** Before the start a customer still pays today's price, so the card shows only the planned percentage. */
export const toSaleCard = (
  { id, name, slug, imageUrl, brandName, scale, stock, condition, ...prices }: SaleEvent['products'][number],
  { status, endsAt }: Pick<SaleEvent, 'status' | 'endsAt'>,
): IProductCardData => {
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
    tags: [...planned, ...(scale ? [scale] : [])],
  };
};
