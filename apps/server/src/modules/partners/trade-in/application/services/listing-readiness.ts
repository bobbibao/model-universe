import type { ICatalogProduct } from '../ports/catalog.interface.js';

const UPLOADS = '/uploads/';

/** The main photo is one the shop uploaded, not a picture from elsewhere. */
export const hasUploadedPhoto = ({ imageUrl }: ICatalogProduct): boolean => imageUrl.startsWith(UPLOADS);

/** What still keeps a unit from going on sale. */
export const missingForSale = (product: ICatalogProduct): string[] => [
  ...(product.sellingPriceVnd && product.priceApprovedAt ? [] : ['S']),
  ...(product.listPriceVnd > 0 ? [] : ['price']),
  ...(product.stock > 0 && product.isAvailable ? [] : ['stock']),
  ...(hasUploadedPhoto(product) ? [] : ['photos']),
];
