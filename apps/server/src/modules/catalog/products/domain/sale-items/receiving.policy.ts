import { ConflictError } from '#common/domain/errors.js';
import type { ItemType } from '../products/item-type.policy.js';

export interface IReceivableProduct {
  readonly id: number;
  readonly kind: 'model' | 'part';
  readonly sku: string;
  readonly partnerId: number | null;
  readonly modelFamilyId: number | null;
  readonly itemType: ItemType;
  /** Its picture shows the goods themselves; otherwise it is a picture of the model from elsewhere. */
  readonly hasUploadedPhoto: boolean;
  /** Its model and conditions as one key; `null` until somebody sorted it into the catalog. */
  readonly combinationKey: string | null;
  readonly catalogReviewRequired: boolean;
  readonly inventoryStatus: string;
  /** The cost of its latest receipt. */
  readonly importPriceVnd: number;
}

/** Whether the shop may take in goods as this product. */
export const assertReceivable = (product: IReceivableProduct): void => {
  if (product.partnerId !== null)
    throw new ConflictError(`${product.sku} belongs to a partner, who manages its stock.`, {
      reason: 'PARTNER_LISTING_REQUIRED',
    });
  // A loose part has no place among the models; its photo is asked for when it goes on sale.
  if (product.kind === 'part') return;
  if (product.combinationKey === null || product.catalogReviewRequired)
    throw new ConflictError(`Check the item type and conditions of ${product.sku} first.`, {
      reason: 'CATALOG_REVIEW_REQUIRED',
    });
  if (product.itemType === 'preowned' && !product.hasUploadedPhoto)
    throw new ConflictError(`${product.sku} is second-hand and needs a real photo first.`, {
      reason: 'REAL_PHOTO_REQUIRED',
    });
};

/** Whether a unit of a customer, already inspected by trade-in, may come in as this product. */
export const assertUnitReceivable = (product: IReceivableProduct): void => {
  if (
    product.kind === 'part' ||
    product.partnerId !== null ||
    product.catalogReviewRequired ||
    product.inventoryStatus !== 'available'
  )
    throw new ConflictError('Choose the approved product of the same model and conditions.', {
      reason: 'PRODUCT_NOT_RECEIVABLE',
    });
  if (!product.hasUploadedPhoto)
    throw new ConflictError(`${product.sku} needs a real photo of the unit first.`, { reason: 'REAL_PHOTO_REQUIRED' });
};

/** Whether units of one product may turn out to be the other: the same model of the shop in another condition. */
export const assertTransferable = (from: IReceivableProduct, to: IReceivableProduct): void => {
  const isSorted = [from, to].every(
    ({ partnerId, combinationKey, catalogReviewRequired }) =>
      partnerId === null && combinationKey !== null && !catalogReviewRequired,
  );
  if (!isSorted || from.modelFamilyId === null || from.modelFamilyId !== to.modelFamilyId)
    throw new ConflictError('Choose two checked combinations of one model of the shop.', {
      reason: 'NOT_THE_SAME_MODEL',
    });
  if ([from, to].some(({ inventoryStatus }) => inventoryStatus !== 'available'))
    throw new ConflictError('One of the products is held back.', { reason: 'PRODUCT_NOT_RECEIVABLE' });
};
