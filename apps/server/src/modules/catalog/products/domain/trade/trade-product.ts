import type { ItemType } from '../products/item-type.policy.js';

/** A product as buyback, trade and pawn see it: what a unit of a customer is priced as, or becomes. */
export interface ITradeProduct {
  readonly id: number;
  /** The seller; `null` for the shop's own goods. */
  readonly partnerId: number | null;
  readonly name: string;
  readonly sku: string;
  readonly slug: string;
  readonly imageUrl: string;
  /** The main photo is one the shop uploaded, not a picture from elsewhere. */
  readonly hasUploadedPhoto: boolean;
  readonly brandName: string;
  readonly modelCode: string | null;
  readonly condition: string;
  readonly modelFamilyId: number | null;
  readonly itemTypeKey: ItemType;
  readonly combinationKey: string | null;
  readonly listPriceVnd: number;
  /** S: what the shop sells the product for. */
  readonly sellingPriceVnd: number | null;
  /** S of a used unit of it; `null` until staff enter one. */
  readonly preownedPriceVnd: number | null;
  readonly priceApprovedAt: Date | null;
  /** The shop may price buyback and pawn with it. */
  readonly isServiceReference: boolean;
  readonly needsReview: boolean;
  readonly isAvailable: boolean;
  readonly isArchived: boolean;
  /** Customers can see it. */
  readonly isListed: boolean;
  readonly stock: number;
}

/** A product for a combination of conditions the catalog did not have. */
export interface INewVariant {
  readonly modelFamilyId: number;
  /** Lends its picture and the start of its SKU. */
  readonly base: Pick<ITradeProduct, 'sku' | 'imageUrl'>;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly sellingPriceVnd: number;
  readonly approvedByUserId: number;
}
