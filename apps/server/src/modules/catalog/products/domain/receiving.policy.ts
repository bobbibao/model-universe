import { ConflictError } from '#common/domain/errors.js';
import type { ItemType } from './item-type.policy.js';

export interface IReceivableProduct {
  readonly id: number;
  readonly sku: string;
  readonly partnerId: number | null;
  readonly itemType: ItemType;
  readonly imageUrl: string;
  /** Its model and conditions as one key; `null` until somebody sorted it into the catalog. */
  readonly combinationKey: string | null;
  readonly catalogReviewRequired: boolean;
  readonly inventoryStatus: string;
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

/** Whether a unit of a customer, already inspected by trade-in, may come in as this product. */
export const assertUnitReceivable = (product: IReceivableProduct): void => {
  if (product.partnerId !== null || product.catalogReviewRequired || product.inventoryStatus !== 'available')
    throw new ConflictError('Choose the approved product of the same model and conditions.', {
      reason: 'PRODUCT_NOT_RECEIVABLE',
    });
  if (!product.imageUrl.startsWith(OWN_PHOTOS))
    throw new ConflictError(`${product.sku} needs a real photo of the unit first.`, { reason: 'REAL_PHOTO_REQUIRED' });
};
