import type { IShopProductCardData } from '@/features/catalog/product-card';
import type { SavedProduct } from './islands/saved-products.island';

/** What the list of saved products knows about each of them. */
export const toSavedCard = ({ productId, isAvailable, product }: SavedProduct): IShopProductCardData => ({
  id: String(productId),
  name: product.name,
  href: `/shop/product/${String(productId)}`,
  imageUrl: product.imageUrl,
  brandName: product.brandName,
  scale: null,
  isOutlet: false,
  isNew: true,
  conditionBadge: '',
  conditions: [],
  listPriceVnd: product.listPriceVnd,
  salePriceVnd: product.salePriceVnd,
  discountPercent: product.discountPercent,
  discountEndsAt: null,
  rating: 0,
  reviewCount: 0,
  sold: 0,
  stock: isAvailable ? product.stock : 0,
  isShopOwned: true,
});
