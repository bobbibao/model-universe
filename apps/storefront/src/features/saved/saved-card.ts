import type { IProductCardData } from '@mu/ui';
import type { SavedProduct } from './islands/saved-products.island';

/** A product that is no longer sold has no page to open. */
export const toSavedCard = ({ productId, isAvailable, product }: SavedProduct): IProductCardData => {
  const { name, brandName, imageUrl, listPriceVnd, salePriceVnd, discountPercent, stock } = product;
  return {
    id: String(productId),
    name,
    brandName,
    imageUrl,
    ...(isAvailable && { href: `/shop/product/${String(productId)}` }),
    ...(salePriceVnd < listPriceVnd
      ? { priceVnd: listPriceVnd, salePriceVnd, discountPercent }
      : { priceVnd: salePriceVnd }),
    stock,
    isSoldOut: !isAvailable || stock <= 0,
  };
};
