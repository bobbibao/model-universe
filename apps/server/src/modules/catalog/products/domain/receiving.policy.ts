import { ConflictError } from '#common/domain/errors.js';
import type { ItemType } from './condition-tree.js';

export interface IReceivableProduct {
  readonly id: number;
  readonly sku: string;
  readonly partnerId: number | null;
  readonly itemType: ItemType;
  readonly imageUrl: string;
  /** Its model and conditions as one key; `null` until somebody sorted it into the catalog. */
  readonly combinationKey: string | null;
  readonly catalogReviewRequired: boolean;
}

/** Photos the shop took itself; anything else is a picture of the model from elsewhere. */
const OWN_PHOTOS = '/uploads/';

/** Whether the shop may take in goods as this product. */
export const assertReceivable = (product: IReceivableProduct): void => {
  if (product.partnerId !== null)
    throw new ConflictError(`${product.sku} belongs to a partner, who manages its stock.`, {
      reason: 'PARTNER_LISTING_REQUIRED',
    });
  if (product.combinationKey === null || product.catalogReviewRequired)
    throw new ConflictError(`Check the item type and conditions of ${product.sku} first.`, {
      reason: 'CATALOG_REVIEW_REQUIRED',
    });
  if (product.itemType === 'preowned' && !product.imageUrl.startsWith(OWN_PHOTOS))
    throw new ConflictError(`${product.sku} is second-hand and needs a real photo first.`, {
      reason: 'REAL_PHOTO_REQUIRED',
    });
};
