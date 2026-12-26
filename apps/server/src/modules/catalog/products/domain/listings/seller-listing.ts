import type { ItemType } from '../products/item-type.policy.js';
import type { IProductSheet } from '../products/product-sheet.js';

export type SellerListingStatus = 'draft' | 'review' | 'rejected' | 'approved' | 'published' | 'hidden';

/** A product with a seller. What a seller may do with it are rules of `partners/marketplace`. */
export interface ISellerListing {
  readonly id: number;
  readonly partnerId: number;
  readonly sku: string;
  readonly status: SellerListingStatus;
  readonly version: number;
  /** The same key is the same listing, for ever. */
  readonly requestKey: string | null;
  readonly requestDigest: string | null;
  readonly imageUrl: string;
  readonly name: string;
  readonly brandName: string;
  readonly modelCode: string;
  readonly scale: string | null;
  readonly description: string;
  readonly descriptionEn: string | null;
  readonly descriptionVi: string | null;
  readonly condition: ItemType;
  readonly assemblyState: IProductSheet['assemblyState'];
  readonly boxCondition: string;
  readonly includedAccessories: readonly string[];
  readonly defects: readonly string[];
  readonly priceVnd: number;
  readonly stock: number;
  readonly dispatchDays: number;
  readonly categoryId: number | null;
  readonly weight: string | null;
  readonly dimensions: string | null;
}
