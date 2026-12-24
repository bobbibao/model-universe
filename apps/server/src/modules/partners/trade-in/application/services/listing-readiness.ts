import type { ICatalogProduct } from '../ports/catalog.interface.js';

/** What still keeps a unit from going on sale. */
export const missingForSale = (product: ICatalogProduct): string[] => [
  ...(product.sellingPriceVnd && product.priceApprovedAt ? [] : ['S']),
  ...(product.listPriceVnd > 0 ? [] : ['price']),
  ...(product.stock > 0 && product.isAvailable ? [] : ['stock']),
  ...(product.hasUploadedPhoto ? [] : ['photos']),
];
